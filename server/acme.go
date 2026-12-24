package main

import (
	"context"
	"crypto"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/mail"
	"os"
	"strings"
	"time"

	"github.com/go-acme/lego/v4/certificate"
	"github.com/go-acme/lego/v4/challenge"
	"github.com/go-acme/lego/v4/lego"
	"github.com/go-acme/lego/v4/providers/dns/alidns"
	"github.com/go-acme/lego/v4/providers/dns/cloudflare"
	"github.com/go-acme/lego/v4/providers/dns/tencentcloud"
	"github.com/go-acme/lego/v4/registration"
)

type order struct {
	Email, Provider, Access, Secret string
	Error                           string
	Tunnel                          int
	Attempt                         int64
}

type account struct {
	email        string
	key          *ecdsa.PrivateKey
	registration *registration.Resource
}

// ACME 账户接口
func (a *account) GetEmail() string                        { return a.email }
func (a *account) GetPrivateKey() crypto.PrivateKey        { return a.key }
func (a *account) GetRegistration() *registration.Resource { return a.registration }

// 同一安装复用账户密钥，交由 lego 完成 DNS-01 验证与清理
func (o order) obtain(domain string) (pair, error) {
	a := account{email: o.Email}
	der, err := os.ReadFile("account.der")
	if errors.Is(err, os.ErrNotExist) {
		a.key, err = ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		if err != nil {
			return pair{}, err
		}
		der, err = x509.MarshalECPrivateKey(a.key)
		if err == nil {
			err = writeFile("account.der", der)
		}
	} else if err == nil {
		a.key, err = x509.ParseECPrivateKey(der)
	}
	if err != nil {
		return pair{}, err
	}
	var provider challenge.Provider
	switch o.Provider {
	case "Cloudflare":
		cfg := cloudflare.NewDefaultConfig()
		cfg.AuthToken = o.Secret
		provider, err = cloudflare.NewDNSProviderConfig(cfg)
	case "阿里云":
		cfg := alidns.NewDefaultConfig()
		cfg.APIKey, cfg.SecretKey = o.Access, o.Secret
		provider, err = alidns.NewDNSProviderConfig(cfg)
	case "腾讯云":
		cfg := tencentcloud.NewDefaultConfig()
		cfg.SecretID, cfg.SecretKey = o.Access, o.Secret
		provider, err = tencentcloud.NewDNSProviderConfig(cfg)
	default:
		return pair{}, errors.New("不支持的 DNS 服务商")
	}
	if err != nil {
		return pair{}, err
	}
	cfg := lego.NewConfig(&a)
	cfg.CADirURL = lego.LEDirectoryProduction
	acme, err := lego.NewClient(cfg)
	if err != nil {
		return pair{}, err
	}
	if err = acme.Challenge.SetDNS01Provider(provider); err != nil {
		return pair{}, err
	}
	a.registration, err = acme.Registration.Register(registration.RegisterOptions{TermsOfServiceAgreed: true})
	if err != nil {
		return pair{}, err
	}
	resource, err := acme.Certificate.Obtain(certificate.ObtainRequest{Domains: []string{domain}, Bundle: true})
	if err != nil {
		return pair{}, err
	}
	return pair{string(resource.Certificate), string(resource.PrivateKey)}, nil
}

// 申请在后台运行，避免 DNS 传播期间阻塞管理页面
func (m *manager) handleACME(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Domain, Email, Provider, Access, Secret string
		Tunnel                                  int
		Agree                                   bool
	}
	if !decode(w, r, &body) {
		return
	}
	domain := strings.ToLower(strings.TrimSpace(body.Domain))
	_, err := mail.ParseAddress(body.Email)
	if err != nil || !domainPattern.MatchString(domain) || !body.Agree || body.Secret == "" || (body.Provider != "Cloudflare" && body.Access == "") {
		http.Error(w, "请确认域名、邮箱、DNS 凭据和服务条款", 400)
		return
	}
	m.Lock()
	defer m.Unlock()
	if m.issuing != "" {
		http.Error(w, "另一张证书正在申请中", 409)
		return
	}
	m.orders[domain] = order{Email: body.Email, Provider: body.Provider, Access: body.Access, Secret: body.Secret, Tunnel: body.Tunnel}
	err = m.beginIssue(domain)
	respond(w, true, err)
}

// 每次只处理一张证书，多个域名可共用同一 DNS 账户
func (m *manager) beginIssue(domain string) error {
	o := m.orders[domain]
	o.Attempt = time.Now().Unix()
	o.Error = ""
	m.orders[domain] = o
	if err := m.saveOrders(); err != nil {
		return err
	}
	m.issuing = domain
	go func() {
		p, err := o.obtain(domain)
		m.Lock()
		defer m.Unlock()
		defer func() { m.issuing = "" }()
		if err == nil {
			err = m.deploy(context.Background(), domain, p, o.Tunnel)
			if err == nil {
				o.Tunnel = 0
			}
		}
		if err != nil {
			o.Error = strings.ReplaceAll(err.Error(), o.Secret, "***")
			if o.Access != "" {
				o.Error = strings.ReplaceAll(o.Error, o.Access, "***")
			}
		}
		m.orders[domain] = o
		if err = m.saveOrders(); err != nil {
			log.Print(err)
		}
	}()
	return nil
}

// 剩余有效期不足三分之一时续期，失败后至少等待 12 小时
func (m *manager) renew(ctx context.Context) {
	ticker := time.NewTicker(time.Minute)
	defer ticker.Stop()
	for {
		m.Lock()
		for domain, o := range m.orders {
			if m.issuing != "" {
				break
			}
			if time.Since(time.Unix(o.Attempt, 0)) < 12*time.Hour {
				continue
			}
			leaf, err := readPair(domain).parse(domain)
			if err == nil && time.Until(leaf.NotAfter) > leaf.NotAfter.Sub(leaf.NotBefore)/3 {
				continue
			}
			if err := m.beginIssue(domain); err != nil {
				log.Print(err)
			}
			break
		}
		m.Unlock()
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// 仅从配置目录加载续期任务
func loadOrders() (map[string]order, error) {
	data, err := os.ReadFile("acme.json")
	if errors.Is(err, os.ErrNotExist) {
		return map[string]order{}, nil
	}
	if err != nil {
		return nil, err
	}
	return parseOrders(data)
}

// 从备份或磁盘恢复时，域名会用于生成证书文件名
func parseOrders(data []byte) (map[string]order, error) {
	var orders map[string]order
	if json.Unmarshal(data, &orders) != nil || orders == nil {
		return nil, errors.New("续期配置无效")
	}
	for domain, o := range orders {
		if !domainPattern.MatchString(domain) || o.Secret == "" {
			return nil, fmt.Errorf("续期任务无效：%s", domain)
		}
	}
	return orders, nil
}
