package main

import (
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"
	"unicode/utf8"
)

// 仅在管理员选择允许查看后保存在应用私有目录，不随配置备份导出
const passwordFile = "remote-password"

// 启用远程控制和修改密码可一次完成，未填写新密码时保留官方密钥
func (m *manager) handleRemote(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Enabled  bool
		Password string
		Remember bool
	}
	if !decode(w, r, &body) {
		return
	}
	if body.Password != "" && utf8.RuneCountInString(body.Password) < 8 {
		http.Error(w, "远程控制密码至少 8 个字符", 400)
		return
	}
	m.Lock()
	defer m.Unlock()
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	if body.Password == "" && ((body.Enabled && cfg.RemoteKey == "") || (body.Remember && cfg.savedPassword() == "")) {
		http.Error(w, "请先设置远程控制密码", 400)
		return
	}
	if cfg.Remote != body.Enabled || body.Password != "" {
		cfg.Remote = body.Enabled
		if err = m.updateService(r.Context(), cfg, body.Password); err != nil {
			respond(w, nil, err)
			return
		}
	}
	if !body.Remember {
		err = os.Remove(passwordFile)
		if errors.Is(err, os.ErrNotExist) {
			err = nil
		}
	} else if body.Password != "" {
		// 使用启动器实际写回的密钥标识本次保存的密码
		cfg, err = readSettings()
		if err == nil && cfg.RemoteKey == "" {
			err = errors.New("启动器未保存新密码")
		}
		if err == nil {
			err = writeFile(passwordFile, []byte(cfg.passwordPrefix()+body.Password))
		}
	}
	respond(w, true, err)
}

// 3.1.9 的 UpdateConfig 不写入远程权限，需在启动器停止后单独更新
func (m *manager) handlePermissions(w http.ResponseWriter, r *http.Request) {
	var body struct{ AllowConfig, AllowUpdate bool }
	if !decode(w, r, &body) {
		return
	}
	m.Lock()
	defer m.Unlock()
	cfg, err := readSettings()
	if err == nil && (cfg.AllowConfig != body.AllowConfig || cfg.AllowUpdate != body.AllowUpdate) {
		err = m.updateConfig(func(raw map[string]json.RawMessage) error {
			raw["remote_management_allow_config"], _ = json.Marshal(body.AllowConfig)
			raw["remote_management_allow_update"], _ = json.Marshal(body.AllowUpdate)
			return nil
		})
	}
	respond(w, true, err)
}

// 两种密码用途不同，仅响应管理员明确指定的查看操作
func (m *manager) handlePassword(w http.ResponseWriter, r *http.Request) {
	var body struct{ Kind string }
	if !decode(w, r, &body) {
		return
	}
	m.Lock()
	defer m.Unlock()
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	var password string
	switch body.Kind {
	case "remote":
		password = cfg.savedPassword()
	case "webui":
		password = cfg.WebPassword
	default:
		http.Error(w, "未知密码类型", 400)
		return
	}
	if password == "" {
		http.Error(w, "本机没有可查看的密码", 400)
		return
	}
	respond(w, password, nil)
}

// 换账号、恢复不同配置或从官方界面改密后，不显示旧密码
func (cfg settings) savedPassword() string {
	data, err := os.ReadFile(passwordFile)
	if err != nil || cfg.RemoteKey == "" {
		return ""
	}
	password, ok := strings.CutPrefix(string(data), cfg.passwordPrefix())
	if !ok {
		return ""
	}
	return password
}

// 用账户与官方密钥的摘要关联本机副本，不重复保存访问密钥
func (cfg settings) passwordPrefix() string {
	return fmt.Sprintf("%x\n", sha256.Sum256([]byte(cfg.Token+"\x00"+cfg.RemoteKey)))
}
