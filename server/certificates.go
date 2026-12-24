package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"
)

var domainPattern = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$`)

type certInfo struct {
	Domain   string `json:"domain"`
	Issuer   string `json:"issuer"`
	Expires  int64  `json:"expires"`
	Error    string `json:"error"`
	Provider string `json:"provider"`
	Task     string `json:"task"`
}

type pair struct {
	Cert string
	Key  string
}

// frpc 按实际访问域名查找文件，通配符证书同样使用具体域名命名
func (p pair) parse(domain string) (*x509.Certificate, error) {
	keyPair, err := tls.X509KeyPair([]byte(p.Cert), []byte(p.Key))
	if err != nil {
		return nil, errors.New("证书链或私钥缺失、格式错误或不匹配")
	}
	leaf := keyPair.Leaf
	if err = leaf.VerifyHostname(domain); err != nil {
		return leaf, errors.New("证书与域名不匹配")
	}
	if time.Now().Before(leaf.NotBefore) {
		return leaf, errors.New("证书尚未生效")
	}
	if time.Now().After(leaf.NotAfter) {
		return leaf, errors.New("证书已过期")
	}
	return leaf, nil
}

// 目录中的证书不需要注册，刷新时同时发现缺少配对文件的域名
func (m *manager) certificates() ([]certInfo, error) {
	entries, err := os.ReadDir(certDir)
	if err != nil {
		return nil, err
	}
	domains := map[string]bool{}
	for _, e := range entries {
		ext := filepath.Ext(e.Name())
		domain := strings.TrimSuffix(e.Name(), ext)
		if (ext == ".crt" || ext == ".key") && domainPattern.MatchString(domain) {
			domains[domain] = true
		}
	}
	for name := range m.orders {
		domains[name] = true
	}
	result := make([]certInfo, 0, len(domains))
	for domain := range domains {
		info := certInfo{Domain: domain}
		p := readPair(domain)
		leaf, err := p.parse(domain)
		if leaf != nil {
			info.Expires = leaf.NotAfter.Unix()
			info.Issuer = leaf.Issuer.CommonName
			if leaf.Issuer.String() == leaf.Subject.String() {
				info.Issuer = "自签名"
			}
		}
		if err != nil {
			info.Error = err.Error()
		}
		if order, ok := m.orders[domain]; ok {
			info.Provider = order.Provider
			info.Task = order.Error
		}
		if m.issuing == domain {
			info.Task = "申请中"
		}
		result = append(result, info)
	}
	slices.SortFunc(result, func(a, b certInfo) int { return strings.Compare(a.Domain, b.Domain) })
	return result, nil
}

// 从启动器工作目录读取 PEM 文件
func readPair(domain string) pair {
	path := filepath.Join(certDir, domain)
	cert, _ := os.ReadFile(path + ".crt")
	key, _ := os.ReadFile(path + ".key")
	return pair{string(cert), string(key)}
}

// 证书写入后才更新云端设置，续期沿用已有绑定
func (m *manager) deploy(ctx context.Context, domain string, p pair, id int) error {
	if _, err := p.parse(domain); err != nil {
		return err
	}
	base := filepath.Join(certDir, domain)
	if err := replaceFiles(map[string][]byte{base + ".crt": []byte(p.Cert), base + ".key": []byte(p.Key)}); err != nil {
		return err
	}
	return m.applyCert(ctx, domain, id)
}

// 绑定前取当前账号，私钥始终留在 NAS 上
func (m *manager) applyCert(ctx context.Context, domain string, id int) error {
	if id != 0 {
		cfg, err := readSettings()
		if err != nil {
			return err
		}
		if err = bindTunnel(ctx, cfg.Token, id, domain); err != nil {
			return fmt.Errorf("本地证书已保留，隧道绑定失败：%w", err)
		}
	}
	if m.child != nil {
		m.stop()
		return m.start()
	}
	return nil
}

// 导入、应用、删除及关闭自动续期
func (m *manager) handleCertificate(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Action, Domain string
		Tunnel         int
		pair
	}
	if !decode(w, r, &body) {
		return
	}
	domain := strings.ToLower(strings.TrimSpace(body.Domain))
	if !domainPattern.MatchString(domain) {
		http.Error(w, "请输入有效的具体域名", 400)
		return
	}
	m.Lock()
	defer m.Unlock()
	if m.issuing == domain {
		http.Error(w, "请等待证书申请完成", 409)
		return
	}
	var err error
	switch body.Action {
	case "import":
		if _, ok := m.orders[domain]; ok {
			http.Error(w, "请先关闭该域名的自动续期", 400)
			return
		}
		err = m.deploy(r.Context(), domain, body.pair, body.Tunnel)
	case "apply":
		if _, err = readPair(domain).parse(domain); err == nil {
			err = m.applyCert(r.Context(), domain, body.Tunnel)
		}
	case "delete", "disable":
		delete(m.orders, domain)
		if err = m.saveOrders(); err == nil && body.Action == "delete" {
			for _, ext := range []string{".crt", ".key"} {
				if e := os.Remove(filepath.Join(certDir, domain+ext)); e != nil && !errors.Is(e, os.ErrNotExist) {
					err = e
				}
			}
		}
	default:
		err = errors.New("未知证书操作")
	}
	respond(w, true, err)
}

// 持久化自动续期设置
func (m *manager) saveOrders() error {
	data, err := json.Marshal(m.orders)
	if err != nil {
		return err
	}
	return writeFile("acme.json", data)
}
