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
	Token   string `json:"token,omitempty"`
	Tunnels []int  `json:"auto_start_tunnels"`
	Level   string `json:"frpc_log_level"`
	TLS     bool   `json:"frpc_force_tls"`
	Remote  bool   `json:"remote_management"`
	Port    int    `json:"webui_port"`
	Version string `json:"version"`
	Frpc    string `json:"last_frpc_version"`
}

// 使用官方启动器的配置作为唯一数据源
func readSettings() (settings, error) {
	cfg := settings{Level: "info", Port: -1, Tunnels: []int{}}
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
	child.cmd.Process.Signal(syscall.SIGTERM)
	select {
	case <-child.done:
	case <-time.After(10 * time.Second):
		syscall.Kill(-child.cmd.Process.Pid, syscall.SIGKILL)
		<-child.done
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
	token := cfg.Token
	cfg.Token = ""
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
	respond(w, map[string]interface{}{
		"pid": pid, "since": since, "failure": m.failure, "configured": token != "", "settings": cfg,
		"local": local, "traffic": stats,
		"logs": recentLogs(token), "certificates": certs, "providers": m.providerList(),
	}, nil)
}

// 只改动面板管理的字段，保留远程管理和 Web UI 的原始配置
func (m *manager) handleSettings(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token, Level string
		TLS          bool
	}
	if !decode(w, r, &body) {
		return
	}
	if !slices.Contains([]string{"info", "warn", "error", "debug", "trace"}, body.Level) {
		http.Error(w, "日志级别无效", 400)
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
	err := m.updateConfig(func(raw map[string]json.RawMessage) error {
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

var sensitive = regexp.MustCompile(`(?i)密钥|密码|口令|token|pass(word)?[ :=]|authorization|webui.+https?://`)

// 仅读取最近日志的末尾，过滤登录和凭据行
func recentLogs(token string) []string {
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
		if token != "" {
			line = strings.ReplaceAll(line, token, "***")
		}
		lines = append(lines, line)
	}
	return lines[max(0, len(lines)-120):]
}
