package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"google.golang.org/protobuf/types/known/emptypb"
)

type tunnel struct {
	ID      int    `json:"id"`
	Name    string `json:"name"`
	Note    string `json:"note"`
	Node    int    `json:"node"`
	Type    string `json:"type"`
	Online  bool   `json:"online"`
	Status  int    `json:"status"`
	Reason  string `json:"status_reason"`
	Remote  string `json:"remote"`
	IP      string `json:"local_ip"`
	Port    int    `json:"local_port"`
	Extra   string `json:"extra,omitempty"`
	Options string `json:"options"`
	HasPass bool   `json:"hasPass"`
	HTTPS   string `json:"https"`
	Locks   struct {
		Edit    bool `json:"edit"`
		Migrate bool `json:"migrate"`
		Delete  bool `json:"delete"`
	} `json:"locks"`
}

type node struct {
	Name        string `json:"name"`
	Host        string `json:"host"`
	Band        string `json:"band"`
	Description string `json:"description"`
	VIP         int    `json:"vip"`
	Flag        int    `json:"flag"`
}

// 账户接口还返回访问密钥，只解码展示所需的字段
type accountInfo struct {
	ID      int      `json:"id"`
	Name    string   `json:"name"`
	Speed   string   `json:"speed"`
	Tunnels int      `json:"tunnels"`
	Traffic [2]int64 `json:"traffic"`
	Group   struct {
		Name    string `json:"name"`
		Level   int    `json:"level"`
		Expires int64  `json:"expires"`
	} `json:"group"`
	Ban *struct {
		Title  string `json:"title"`
		Reason string `json:"reason"`
	} `json:"ban,omitempty"`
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
	if token == "" && path != "system/clients" {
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
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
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
	if res.StatusCode != http.StatusOK && res.StatusCode != http.StatusCreated {
		var msg struct{ Msg string }
		json.NewDecoder(res.Body).Decode(&msg)
		if token != "" {
			msg.Msg = strings.ReplaceAll(msg.Msg, token, "***")
		}
		return fmt.Errorf("SakuraFrp (%d) %s", res.StatusCode, msg.Msg)
	}
	if err = json.NewDecoder(res.Body).Decode(dst); err != nil {
		return fmt.Errorf("无法读取 %s 响应：%w", path, err)
	}
	return nil
}

// 仅按需查询官方公布的版本，不向浏览器传递安装包或下载地址
func handleVersions(w http.ResponseWriter, r *http.Request) {
	type release struct {
		Version string `json:"ver"`
	}
	var clients struct {
		Unix release `json:"unix"`
		Frpc release `json:"frpc"`
	}
	err := sakura(r.Context(), "", "system/clients", nil, &clients)
	if err == nil && (clients.Unix.Version == "" || clients.Frpc.Version == "") {
		err = errors.New("暂时无法获取官方版本")
	}
	respond(w, map[string]string{"launcher": clients.Unix.Version, "frpc": clients.Frpc.Version}, err)
}

// 并行读取独立的账户数据，单项失败时仍可查看其余结果
func (m *manager) handleNetwork(w http.ResponseWriter, r *http.Request) {
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	tunnels := []tunnel{}
	nodes := map[int]node{}
	var profile *accountInfo
	var stats struct {
		Time  int64     `json:"time"`
		Nodes []metrics `json:"nodes"`
	}
	warnings := []string{}
	tunnelsLoaded := false
	if cfg.Token != "" {
		var wg sync.WaitGroup
		var user accountInfo
		requests := map[string]interface{}{"tunnels": &tunnels, "nodes": &nodes, "node/stats": &stats, "user/info": &user}
		failures := make(chan string, len(requests))
		for path, dst := range requests {
			wg.Go(func() {
				if err := sakura(r.Context(), cfg.Token, path, nil, dst); err != nil {
					failures <- err.Error()
				} else if path == "user/info" {
					profile = &user
				} else if path == "tunnels" {
					tunnelsLoaded = true
				}
			})
		}
		wg.Wait()
		close(failures)
		for message := range failures {
			warnings = append(warnings, message)
		}
	}
	for i, t := range tunnels {
		if match := autoHTTPS.FindStringSubmatch(t.Extra); match != nil {
			tunnels[i].HTTPS = strings.TrimSpace(match[1])
		}
		// 只向前端提供可公开编辑的参数
		options, _, access := splitOptions(t.Extra, accessKey(t.Type))
		tunnels[i].Options = options
		tunnels[i].HasPass = access != ""
		tunnels[i].Extra = ""
	}
	respond(w, map[string]interface{}{
		"tunnels": tunnels, "tunnelsLoaded": tunnelsLoaded, "account": profile,
		"nodes": nodes, "stats": stats, "warnings": warnings,
	}, nil)
}

// 启动器运行时直接启停单条隧道，停止时编辑下次自启清单
func (m *manager) handleTunnel(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID      int
		Enabled bool
	}
	if !decode(w, r, &body) {
		return
	}
	if body.ID <= 0 || body.ID > math.MaxInt32 {
		http.Error(w, "隧道 ID 无效", 400)
		return
	}
	m.Lock()
	defer m.Unlock()
	respond(w, true, m.setAutoStart(r.Context(), body.ID, body.Enabled))
}

// 启动器会把启用的隧道写回自启清单，不在运行时直接修改配置文件
func (m *manager) setAutoStart(ctx context.Context, id int, enabled bool) error {
	if m.child != nil {
		// 新建的云端隧道可能还不在启动器的缓存中
		if m.child.tunnels[int32(id)] == nil && enabled {
			if err := m.invoke(ctx, "ReloadTunnels", &emptypb.Empty{}); err != nil {
				return err
			}
		}
		return m.invoke(ctx, "UpdateTunnel", &tunnelUpdate{
			Action: updateTunnel, Tunnel: &localTunnel{ID: int32(id), Enabled: enabled},
		})
	}
	return m.updateConfig(func(raw map[string]json.RawMessage) error {
		var ids []int
		if data, ok := raw["auto_start_tunnels"]; ok {
			if err := json.Unmarshal(data, &ids); err != nil {
				return err
			}
		}
		if enabled && !slices.Contains(ids, id) {
			ids = append(ids, id)
		}
		if !enabled {
			ids = slices.DeleteFunc(ids, func(current int) bool { return current == id })
		}
		raw["auto_start_tunnels"], _ = json.Marshal(ids)
		return nil
	})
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
