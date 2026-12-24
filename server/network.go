package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

type tunnel struct {
	ID      int    `json:"id"`
	Name    string `json:"name"`
	Note    string `json:"note"`
	Node    int    `json:"node"`
	Type    string `json:"type"`
	Online  bool   `json:"online"`
	Status  int    `json:"status"`
	Remote  string `json:"remote"`
	IP      string `json:"local_ip"`
	Port    int    `json:"local_port"`
	Extra   string `json:"extra,omitempty"`
	Options string `json:"options"`
	HTTPS   string `json:"https"`
	Locks   struct {
		Edit    bool `json:"edit"`
		Migrate bool `json:"migrate"`
	} `json:"locks"`
}

type node struct {
	Name string `json:"name"`
	Host string `json:"host"`
	Band string `json:"band"`
	Flag int    `json:"flag"`
}

type metrics struct {
	ID     int     `json:"id"`
	Online int     `json:"online"`
	Load   float64 `json:"load"`
	Uptime int64   `json:"uptime"`
}

var client = &http.Client{Timeout: 12 * time.Second}
var autoHTTPS = regexp.MustCompile(`(?mi)^[ \t]*auto_https[ \t]*=[ \t]*([^\r\n]*)`)

// 按 SakuraFrp API v4 规范使用独立客户端标识
func sakura(ctx context.Context, token, path string, form url.Values, dst interface{}) error {
	if token == "" {
		return errors.New("尚未配置访问密钥")
	}
	method := http.MethodGet
	if form != nil {
		method = http.MethodPost
	}
	req, err := http.NewRequestWithContext(ctx, method, "https://api.natfrp.com/v4/"+path, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("User-Agent", "SakuraFrp-fnOS/1.0 (https://github.com/LF112/sakurafrp-fnos)")
	if form != nil {
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	}
	res, err := client.Do(req)
	if err != nil {
		return fmt.Errorf("无法连接 SakuraFrp：%w", err)
	}
	defer res.Body.Close()
	if res.StatusCode == http.StatusNoContent && dst == nil {
		return nil
	}
	if res.StatusCode != 200 {
		var msg struct{ Msg string }
		json.NewDecoder(res.Body).Decode(&msg)
		return fmt.Errorf("SakuraFrp (%d) %s", res.StatusCode, strings.ReplaceAll(msg.Msg, token, "***"))
	}
	if err = json.NewDecoder(res.Body).Decode(dst); err != nil {
		return fmt.Errorf("无法读取 %s 响应：%w", path, err)
	}
	return nil
}

// 隧道与节点状态分别读取，部分接口不可用时仍可查看其余结果
func (m *manager) handleNetwork(w http.ResponseWriter, r *http.Request) {
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	tunnels := []tunnel{}
	nodes := map[int]node{}
	var stats struct {
		Time  int64     `json:"time"`
		Nodes []metrics `json:"nodes"`
	}
	warnings := []string{}
	if cfg.Token != "" {
		for path, dst := range map[string]interface{}{"tunnels": &tunnels, "nodes": &nodes, "node/stats": &stats} {
			if err := sakura(r.Context(), cfg.Token, path, nil, dst); err != nil {
				warnings = append(warnings, err.Error())
			}
		}
	}
	for i, t := range tunnels {
		if match := autoHTTPS.FindStringSubmatch(t.Extra); match != nil {
			tunnels[i].HTTPS = strings.TrimSpace(match[1])
		}
		// 只向前端提供可公开编辑的参数
		tunnels[i].Options, _ = splitOptions(t.Extra)
		tunnels[i].Extra = ""
	}
	respond(w, map[string]interface{}{"tunnels": tunnels, "nodes": nodes, "stats": stats, "warnings": warnings}, nil)
}

// 只改变本机自启清单，不删除云端隧道
func (m *manager) handleTunnel(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID      int
		Enabled bool
	}
	if !decode(w, r, &body) {
		return
	}
	if body.ID <= 0 {
		http.Error(w, "隧道 ID 无效", 400)
		return
	}
	m.Lock()
	defer m.Unlock()
	err := m.updateConfig(func(raw map[string]json.RawMessage) error {
		var ids []int
		if data, ok := raw["auto_start_tunnels"]; ok {
			if err := json.Unmarshal(data, &ids); err != nil {
				return err
			}
		}
		if body.Enabled && !slices.Contains(ids, body.ID) {
			ids = append(ids, body.ID)
		}
		if !body.Enabled {
			ids = slices.DeleteFunc(ids, func(id int) bool { return id == body.ID })
		}
		raw["auto_start_tunnels"], _ = json.Marshal(ids)
		return nil
	})
	respond(w, true, err)
}

// 每次写入前读取目标隧道的锁定状态及完整参数
func targetTunnel(ctx context.Context, token string, id int) (tunnel, error) {
	var tunnels []tunnel
	if err := sakura(ctx, token, "tunnels", nil, &tunnels); err != nil {
		return tunnel{}, err
	}
	for _, t := range tunnels {
		if t.ID == id {
			return t, nil
		}
	}
	return tunnel{}, errors.New("未找到目标隧道")
}

// 部署时只改动目标隧道的 auto_https，保留认证等其他额外参数
func bindTunnel(ctx context.Context, token string, id int, domain string) error {
	t, err := targetTunnel(ctx, token, id)
	if err != nil {
		return err
	}
	if t.Locks.Edit {
		return errors.New("该隧道已锁定编辑")
	}
	if t.Type != "tcp" && t.Type != "https" {
		return errors.New("请选择 TCP 或 HTTPS 隧道")
	}
	line := "auto_https = " + domain
	extra := strings.TrimSpace(t.Extra + "\n" + line)
	if autoHTTPS.MatchString(t.Extra) {
		extra = autoHTTPS.ReplaceAllString(t.Extra, line)
	}
	var result struct{ Extra string }
	err = sakura(ctx, token, "tunnel/edit", url.Values{"id": {strconv.Itoa(id)}, "extra": {extra}}, &result)
	if err != nil {
		return err
	}
	match := autoHTTPS.FindStringSubmatch(result.Extra)
	if match == nil || strings.TrimSpace(match[1]) != domain {
		return errors.New("平台未确认自动 HTTPS 设置，请检查隧道配置")
	}
	return nil
}
