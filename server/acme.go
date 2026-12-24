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
	"maps"
	"net"
	"net/http"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/go-acme/lego/v4/certificate"
	"github.com/go-acme/lego/v4/challenge"
	"github.com/go-acme/lego/v4/challenge/dns01"
	"github.com/go-acme/lego/v4/lego"
	"github.com/go-acme/lego/v4/providers/dns/alidns"
	"github.com/go-acme/lego/v4/providers/dns/cloudflare"
	"github.com/go-acme/lego/v4/providers/dns/tencentcloud"
	"github.com/go-acme/lego/v4/registration"
)

// 服务商凭据只保存一份，续期任务通过标识引用
type acmeConfig struct {
	Providers map[string]dnsProvider
	Orders    map[string]order
}

type order struct {
	Email    string `json:"Email,omitempty"`
	Provider string
	Error    string
	Tunnel   int
	Attempt  int64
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
func (o order) obtain(domain string, dns dnsProvider) (pair, error) {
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
	switch dns.Kind {
	case "Cloudflare":
		cfg := cloudflare.NewDefaultConfig()
		cfg.AuthToken = dns.Secret
		provider, err = cloudflare.NewDNSProviderConfig(cfg)
	case "阿里云":
		cfg := alidns.NewDefaultConfig()
		cfg.APIKey, cfg.SecretKey = dns.Access, dns.Secret
		provider, err = alidns.NewDNSProviderConfig(cfg)
	case "腾讯云":
		cfg := tencentcloud.NewDefaultConfig()
		cfg.SecretID, cfg.SecretKey = dns.Access, dns.Secret
		provider, err = tencentcloud.NewDNSProviderConfig(cfg)
	case "DNSPod":
		provider = &dnsPodChallenge{provider: dns}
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
	if err = acme.Challenge.SetDNS01Provider(provider, dns01.WrapPreCheck(checkDNSPropagation)); err != nil {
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

// 根域名的 NS 查询可能只返回 CNAME，此时向 SOA 指定的主服务器核对验证记录
func checkDNSPropagation(_ string, fqdn, value string, check dns01.PreCheckFunc) (bool, error) {
	ready, err := check(fqdn, value)
	// lego 未为缺少 NS 记录定义独立错误类型，其他错误仍按原流程重试
	if err == nil || !strings.HasSuffix(err.Error(), "] could not determine authoritative nameservers") {
		return ready, err
	}
	primary, err := dns01.FindPrimaryNsByFqdn(fqdn)
	if err != nil {
		return false, err
	}
	resolver := net.Resolver{
		PreferGo: true,
		Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
			var dialer net.Dialer
			return dialer.DialContext(ctx, network, net.JoinHostPort(primary, "53"))
		},
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	records, err := resolver.LookupTXT(ctx, fqdn)
	if err != nil {
		return false, fmt.Errorf("向 %s 查询 TXT 记录失败：%w", primary, err)
	}
	if !slices.Contains(records, value) {
		return false, fmt.Errorf("%s 尚未返回 %s 的预期 TXT 记录", primary, fqdn)
	}
	return true, nil
}

// 申请在后台运行，避免 DNS 传播期间阻塞管理页面
func (m *manager) handleACME(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Domain, Provider string
		Tunnel           int
		Agree            bool
	}
	if !decode(w, r, &body) {
		return
	}
	domain := strings.ToLower(strings.TrimSpace(body.Domain))
	if !domainPattern.MatchString(domain) || !body.Agree {
		http.Error(w, "请确认域名和服务条款", 400)
		return
	}
	m.Lock()
	defer m.Unlock()
	if _, ok := m.acme.Providers[body.Provider]; !ok {
		http.Error(w, "请选择已添加的 DNS 服务商", 400)
		return
	}
	if m.issuing != "" {
		http.Error(w, "另一张证书正在申请中", 409)
		return
	}
	err := m.beginIssue(domain, order{Provider: body.Provider, Tunnel: body.Tunnel})
	respond(w, true, err)
}

// 每次只处理一张证书，续期时使用服务商最新的凭据
func (m *manager) beginIssue(domain string, o order) error {
	dns := m.acme.Providers[o.Provider]
	o.Attempt = time.Now().Unix()
	o.Error = ""
	next := m.acme
	next.Orders = maps.Clone(m.acme.Orders)
	next.Orders[domain] = o
	if err := next.save(); err != nil {
		return err
	}
	m.acme = next
	m.issuing = domain
	go func() {
		p, err := o.obtain(domain, dns)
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
			o.Error = strings.ReplaceAll(err.Error(), dns.Secret, "***")
			if dns.Access != "" {
				o.Error = strings.ReplaceAll(o.Error, dns.Access, "***")
			}
		}
		m.acme.Orders[domain] = o
		if err = m.acme.save(); err != nil {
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
		for domain, o := range m.acme.Orders {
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
			if err := m.beginIssue(domain, o); err != nil {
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

// 统一写入任务及引用的 DNS 服务商
func (cfg acmeConfig) save() error {
	data, err := json.Marshal(cfg)
	if err != nil {
		return err
	}
	return writeFile("acme.json", data)
}

// 读取本机续期配置
func loadACME() (acmeConfig, error) {
	data, err := os.ReadFile("acme.json")
	if errors.Is(err, os.ErrNotExist) {
		data = []byte("{}")
	} else if err != nil {
		return acmeConfig{}, err
	}
	return parseACME(data)
}

// 兼容旧版按域名内嵌凭据的配置和加密备份，相同凭据合并为一个服务商
func parseACME(data []byte) (acmeConfig, error) {
	var cfg acmeConfig
	invalid := errors.New("续期配置无效")
	if json.Unmarshal(data, &cfg) != nil {
		return cfg, invalid
	}
	if cfg.Orders == nil && cfg.Providers == nil {
		var old map[string]struct {
			order
			Access, Secret string
		}
		if json.Unmarshal(data, &old) != nil || old == nil {
			return cfg, invalid
		}
		cfg = acmeConfig{Providers: map[string]dnsProvider{}, Orders: map[string]order{}}
		ids := map[dnsProvider]string{}
		for _, domain := range slices.Sorted(maps.Keys(old)) {
			task := old[domain]
			p := dnsProvider{Kind: task.Provider, Access: task.Access, Secret: task.Secret}
			id, ok := ids[p]
			if !ok {
				id = domain
				ids[p] = id
				p.Name = p.Kind + " · " + domain
				cfg.Providers[id] = p
			}
			task.Provider = id
			cfg.Orders[domain] = task.order
		}
	}
	if cfg.Orders == nil || cfg.Providers == nil {
		return cfg, invalid
	}
	for id, p := range cfg.Providers {
		if id == "" || strings.TrimSpace(p.Name) == "" || p.validate() != nil {
			return cfg, invalid
		}
	}
	for domain, o := range cfg.Orders {
		if _, ok := cfg.Providers[o.Provider]; !ok || !domainPattern.MatchString(domain) {
			return cfg, fmt.Errorf("续期任务无效：%s", domain)
		}
	}
	return cfg, nil
}
