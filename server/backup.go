package main

import (
	"bytes"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"filippo.io/age"
	"filippo.io/age/armor"
)

type archive struct {
	Version int
	Files   map[string][]byte
}

// 限制备份和恢复的文件范围，排除日志、锁文件和启动器临时备份
func allowed(path string) bool {
	switch path {
	case "config.json", "webui.crt", "webui.key", "account.der", "acme.json":
		return true
	}
	name, ok := strings.CutPrefix(path, certDir+"/")
	ext := filepath.Ext(name)
	return ok && (ext == ".key" || ext == ".crt") && domainPattern.MatchString(strings.TrimSuffix(name, ext))
}

// 备份包含访问凭据和私钥，使用 age 口令加密
func (m *manager) handleBackup(w http.ResponseWriter, r *http.Request) {
	var body struct{ Password string }
	if !decode(w, r, &body) {
		return
	}
	if len(body.Password) < 8 {
		http.Error(w, "备份密码至少 8 个字符", 400)
		return
	}
	recipient, err := age.NewScryptRecipient(body.Password)
	if err != nil {
		respond(w, nil, err)
		return
	}
	m.Lock()
	data, err := collectFiles()
	m.Unlock()
	if err != nil {
		respond(w, nil, err)
		return
	}
	buf := new(bytes.Buffer)
	enc := armor.NewWriter(buf)
	writer, err := age.Encrypt(enc, recipient)
	if err == nil {
		err = json.NewEncoder(writer).Encode(archive{1, data})
	}
	if err == nil {
		err = writer.Close()
	}
	if err == nil {
		err = enc.Close()
	}
	if err != nil {
		respond(w, nil, err)
		return
	}
	if buf.Len() > 5<<20 {
		http.Error(w, "备份超过 5 MiB，无法在管理器内恢复", 400)
		return
	}
	w.Header().Set("Content-Type", "application/octet-stream")
	w.Header().Set("Content-Disposition", `attachment; filename="sakurafrp.age"`)
	w.Write(buf.Bytes())
}

// 读取可迁移配置，保留未配置 ACME 时的空任务列表
func collectFiles() (map[string][]byte, error) {
	data := map[string][]byte{"acme.json": []byte("{}")}
	for _, dir := range []string{".", certDir} {
		entries, err := os.ReadDir(dir)
		if err != nil {
			return nil, err
		}
		for _, e := range entries {
			path := filepath.Join(dir, e.Name())
			if !allowed(path) || !e.Type().IsRegular() {
				continue
			}
			data[path], err = os.ReadFile(path)
			if err != nil {
				return nil, err
			}
		}
	}
	if len(data["config.json"]) == 0 {
		return nil, errors.New("请先配置启动器")
	}
	return data, nil
}

// 完整解密和校验后再停止服务，保留未同名的本地证书
func (m *manager) handleRestore(w http.ResponseWriter, r *http.Request) {
	var body struct{ Password, Content string }
	if !decode(w, r, &body) {
		return
	}
	files, acme, err := unpack(body.Password, body.Content)
	if err != nil {
		respond(w, nil, err)
		return
	}
	m.Lock()
	defer m.Unlock()
	if m.issuing != "" {
		http.Error(w, "请等待证书申请完成", 409)
		return
	}
	err = m.apply(func() error {
		if err := replaceFiles(files); err != nil {
			return err
		}
		m.acme = acme
		return nil
	})
	respond(w, true, err)
}

// 备份路径按白名单恢复，不能由归档指定任意目标
func unpack(password, content string) (map[string][]byte, acmeConfig, error) {
	invalid := errors.New("备份密码错误或文件损坏")
	id, err := age.NewScryptIdentity(password)
	if err != nil {
		return nil, acmeConfig{}, invalid
	}
	id.SetMaxWorkFactor(18)
	reader, err := age.Decrypt(armor.NewReader(strings.NewReader(content)), id)
	if err != nil {
		return nil, acmeConfig{}, invalid
	}
	data, err := io.ReadAll(reader)
	if err != nil {
		return nil, acmeConfig{}, invalid
	}
	var a archive
	var cfg settings
	if json.Unmarshal(data, &a) != nil || a.Version != 1 || json.Unmarshal(a.Files["config.json"], &cfg) != nil || cfg.Token == "" {
		return nil, acmeConfig{}, invalid
	}
	for name, b := range a.Files {
		if !allowed(name) {
			return nil, acmeConfig{}, invalid
		}
		if name == "account.der" {
			if _, err := x509.ParseECPrivateKey(b); err != nil {
				return nil, acmeConfig{}, invalid
			}
		}
		if strings.HasSuffix(name, ".crt") || strings.HasSuffix(name, ".key") {
			base := strings.TrimSuffix(name, filepath.Ext(name))
			if _, err := tls.X509KeyPair(a.Files[base+".crt"], a.Files[base+".key"]); err != nil {
				return nil, acmeConfig{}, errors.New("备份中的证书与私钥不匹配：" + base)
			}
		}
	}
	acme, err := parseACME(a.Files["acme.json"])
	return a.Files, acme, err
}

// 文件写入失败时恢复已覆盖的配置和证书
func replaceFiles(files map[string][]byte) error {
	previous := map[string][]byte{}
	for path := range files {
		data, err := os.ReadFile(path)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
		previous[path] = data
	}
	var written []string
	for path, data := range files {
		if err := writeFile(path, data); err != nil {
			for _, name := range written {
				if old := previous[name]; old == nil {
					err = errors.Join(err, os.Remove(name))
				} else {
					err = errors.Join(err, writeFile(name, old))
				}
			}
			return err
		}
		written = append(written, path)
	}
	return nil
}
