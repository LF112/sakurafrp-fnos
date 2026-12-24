package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"syscall"
	"time"

	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials/insecure"
)

type launcher struct {
	control
	cmd   *exec.Cmd
	done  chan struct{}
	since time.Time
}

type settings struct {
	publicSettings
	WebPassword    string `json:"webui_pass"`
	RemoteKey      string `json:"remote_management_key"`
	Proxy          string `json:"api_proxy"`
	UpdateInterval int32  `json:"update_interval"`
	Token          string `json:"token,omitempty"`
}

// 状态接口只返回这组公开字段
type publicSettings struct {
	Tunnels     []int  `json:"auto_start_tunnels"`
	Level       string `json:"frpc_log_level"`
	TLS         bool   `json:"frpc_force_tls"`
	TrafficOpt  int32  `json:"frpc_traffic_opt"`
	Remote      bool   `json:"remote_management"`
	AllowConfig bool   `json:"remote_management_allow_config"`
	AllowUpdate bool   `json:"remote_management_allow_update"`
	Port        int    `json:"webui_port"`
	Version     string `json:"version"`
	Frpc        string `json:"last_frpc_version"`
}

// 使用官方启动器的配置作为唯一数据源
func readSettings() (settings, error) {
	cfg := settings{
		publicSettings: publicSettings{Level: "info", Port: -1, Tunnels: []int{}, AllowConfig: true, AllowUpdate: true},
		UpdateInterval: -1,
	}
	data, err := os.ReadFile("config.json")
	if errors.Is(err, os.ErrNotExist) {
		return cfg, nil
	}
	if err != nil {
		return cfg, err
	}
	err = json.Unmarshal(data, &cfg)
	return cfg, err
}

// 由应用管理启动器生命周期，隧道重连仍交给官方服务
func (m *manager) start() error {
	if m.child != nil {
		return nil
	}
	cfg, err := readSettings()
	if err != nil {
		return err
	}
	if cfg.Token == "" {
		return errors.New("请先保存访问密钥")
	}
	wd, err := os.Getwd()
	if err != nil {
		return err
	}
	bin := filepath.Join(m.target, "server")
	// 控制接口只监听应用私有目录，不需要启用官方 Web UI
	socket := filepath.Join(wd, "control.sock")
	conn, err := grpc.NewClient("unix://"+socket, grpc.WithTransportCredentials(insecure.NewCredentials()))
	if err != nil {
		return err
	}
	cmd := exec.Command(filepath.Join(bin, "natfrp-service"), "--daemon")
	cmd.Env = append(os.Environ(), "NATFRP_SERVICE_WD="+wd, "NATFRP_SERVICE_SOCK="+socket, "NATFRP_FRPC_PATH="+filepath.Join(bin, "frpc"))
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Stderr = os.Stderr
	if err := cmd.Start(); err != nil {
		conn.Close()
		return err
	}
	child := &launcher{
		control: control{conn: conn, stats: make(map[int32]*traffic)},
		cmd:     cmd, done: make(chan struct{}), since: time.Now(),
	}
	m.child = child
	m.failure = ""
	ctx, cancel := context.WithCancel(context.Background())
	m.watch(ctx, &child.control)
	go func() {
		err := cmd.Wait()
		cancel()
		conn.Close()
		close(child.done)
		m.Lock()
		defer m.Unlock()
		if m.child != child {
			return
		}
		m.child = nil
		m.failure = fmt.Sprintf("启动器意外退出，5 秒后重试 (%v)", err)
		time.AfterFunc(5*time.Second, func() {
			m.Lock()
			defer m.Unlock()
			if m.failure == "" {
				return
			}
			if err := m.start(); err != nil {
				m.failure = err.Error()
			}
		})
	}()
	return nil
}

// 先等待服务保存自启列表，超时再退出整个进程组
func (m *manager) stop() {
	m.failure = ""
	child := m.child
	if child == nil {
		return
	}
	m.child = nil
	// 3.1.9 断网退出时可能丢失或写空配置，保留停止前的内容直到写回完成
	before, _ := os.ReadFile("config.json")
	child.cmd.Process.Signal(syscall.SIGTERM)
	select {
	case <-child.done:
	case <-time.After(10 * time.Second):
		syscall.Kill(-child.cmd.Process.Pid, syscall.SIGKILL)
		<-child.done
	}
	after, err := os.ReadFile("config.json")
	if (errors.Is(err, os.ErrNotExist) || err == nil && !json.Valid(after)) && json.Valid(before) {
		if err := writeFile("config.json", before); err != nil {
			m.failure = "恢复启动器配置失败：" + err.Error()
		}
	}
}

// 保存配置或证书前停止启动器，操作结束后恢复原运行状态
func (m *manager) apply(change func() error) error {
	running := m.child != nil
	if running {
		m.stop()
	}
	err := change()
	if running {
		if startErr := m.start(); startErr != nil {
			m.failure = startErr.Error()
			return errors.Join(err, startErr)
		}
	}
	return err
}

// 启停状态跨应用重启保留
func (m *manager) handleService(w http.ResponseWriter, r *http.Request) {
	var body struct{ Action string }
	if !decode(w, r, &body) {
		return
	}
	m.Lock()
	defer m.Unlock()
	var err error
	switch body.Action {
	case "start", "restart":
		if body.Action == "restart" {
			m.stop()
		}
		err = m.start()
		if err == nil {
			os.Remove("paused")
		}
	case "stop":
		err = writeFile("paused", nil)
		if err == nil {
			m.stop()
		}
	default:
		err = errors.New("未知操作")
	}
	respond(w, true, err)
}

// 不把访问密钥或远程管理凭据返回前端
func (m *manager) handleState(w http.ResponseWriter, r *http.Request) {
	m.Lock()
	defer m.Unlock()
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	certs, err := m.certificates()
	if err != nil {
		respond(w, nil, err)
		return
	}
	remotePassword := cfg.savedPassword()
	var pid int
	var since int64
	var local map[int32]*localTunnel
	var stats map[int32]*traffic
	if m.child != nil {
		pid = m.child.cmd.Process.Pid
		since = m.child.since.Unix()
		local = m.child.tunnels
		stats = m.child.stats
	}
	// 自定义代理可能包含用户名和密码，只提供界面所需的开关状态
	options := struct {
		publicSettings
		BypassProxy bool `json:"bypassProxy"`
		CustomProxy bool `json:"customProxy"`
		AutoUpdate  bool `json:"autoUpdate"`
	}{cfg.publicSettings, cfg.Proxy != "system", cfg.Proxy != "" && cfg.Proxy != "system", cfg.UpdateInterval != -1}
	respond(w, map[string]interface{}{
		"pid": pid, "since": since, "failure": m.failure, "configured": cfg.Token != "", "settings": options,
		"remoteConfigured": cfg.RemoteKey != "", "remoteSaved": remotePassword != "", "webuiConfigured": cfg.WebPassword != "",
		"local": local, "traffic": stats,
		"logs": recentLogs(cfg.Token, cfg.WebPassword, remotePassword, cfg.RemoteKey), "certificates": certs, "providers": m.providerList(),
	}, nil)
}

// 运行中通过本机接口更新 frpc 选项，替换访问密钥才需要重启
func (m *manager) handleSettings(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token, Level            string
		TLS                     bool
		TrafficOpt              *int32
		BypassProxy, AutoUpdate *bool
	}
	if !decode(w, r, &body) {
		return
	}
	if !slices.Contains([]string{"info", "warn", "error", "debug", "trace"}, body.Level) {
		http.Error(w, "日志级别无效", 400)
		return
	}
	if body.TrafficOpt != nil && (*body.TrafficOpt < 0 || *body.TrafficOpt > 10) {
		http.Error(w, "连接优化策略无效", 400)
		return
	}
	body.Token = strings.TrimSpace(body.Token)
	if body.Token != "" {
		var tunnels []tunnel
		if err := sakura(r.Context(), body.Token, "tunnels", nil, &tunnels); err != nil {
			respond(w, nil, err)
			return
		}
	}
	m.Lock()
	defer m.Unlock()
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	cfg.Level, cfg.TLS = body.Level, body.TLS
	if body.TrafficOpt != nil {
		cfg.TrafficOpt = *body.TrafficOpt
	}
	if body.BypassProxy != nil && (cfg.Proxy == "" || cfg.Proxy == "system") {
		cfg.Proxy = "system"
		if *body.BypassProxy {
			cfg.Proxy = ""
		}
	}
	// 只在重新启用时恢复官方默认周期，保留手动配置的间隔
	if body.AutoUpdate != nil {
		if !*body.AutoUpdate {
			cfg.UpdateInterval = -1
		} else if cfg.UpdateInterval == -1 {
			cfg.UpdateInterval = 86400
		}
	}
	if m.child != nil && body.Token == "" {
		respond(w, true, m.updateService(r.Context(), cfg, ""))
		return
	}
	err = m.updateConfig(func(raw map[string]json.RawMessage) error {
		if body.Token != "" {
			var old string
			json.Unmarshal(raw["token"], &old)
			if old != body.Token {
				raw["auto_start_tunnels"] = json.RawMessage("[]")
			}
			raw["token"], _ = json.Marshal(body.Token)
		}
		raw["frpc_log_level"], _ = json.Marshal(body.Level)
		raw["frpc_force_tls"], _ = json.Marshal(body.TLS)
		if body.TrafficOpt != nil {
			raw["frpc_traffic_opt"], _ = json.Marshal(*body.TrafficOpt)
		}
		if body.BypassProxy != nil {
			raw["api_proxy"], _ = json.Marshal(cfg.Proxy)
		}
		if body.AutoUpdate != nil {
			raw["update_interval"], _ = json.Marshal(cfg.UpdateInterval)
		}
		return nil
	})
	respond(w, true, err)
}

// 停止后重新读取，避免覆盖启动器退出时写回的设置
func (m *manager) updateConfig(change func(map[string]json.RawMessage) error) error {
	return m.apply(func() error {
		raw := map[string]json.RawMessage{"webui_port": []byte("-1"), "update_interval": []byte("-1")}
		data, err := os.ReadFile("config.json")
		if err == nil {
			if json.Unmarshal(data, &raw) != nil || raw == nil {
				return errors.New("启动器配置解析失败")
			}
		} else if !errors.Is(err, os.ErrNotExist) {
			return err
		}
		if err = change(raw); err != nil {
			return err
		}
		data, err = json.MarshalIndent(raw, "", "  ")
		if err != nil {
			return err
		}
		return writeFile("config.json", data)
	})
}

var sensitive = regexp.MustCompile(`(?i)密钥|密码|口令|访问码|token|auth_totp|pass(word)?[ :=]|authorization|webui.+https?://`)

// 仅读取最近日志的末尾，过滤登录和凭据行
func recentLogs(secrets ...string) []string {
	files, _ := filepath.Glob("Logs/natfrp-service.*.log")
	lines := []string{}
	if len(files) == 0 {
		return lines
	}
	f, err := os.Open(files[len(files)-1])
	if err != nil {
		return lines
	}
	defer f.Close()
	f.Seek(-65536, io.SeekEnd)
	buf, _ := io.ReadAll(io.LimitReader(f, 65536))
	for _, line := range strings.Split(string(buf), "\n") {
		if line == "" || sensitive.MatchString(line) {
			continue
		}
		for _, secret := range secrets {
			if secret != "" {
				line = strings.ReplaceAll(line, secret, "***")
			}
		}
		lines = append(lines, line)
	}
	return lines[max(0, len(lines)-120):]
}
