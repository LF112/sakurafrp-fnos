package main

import (
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
)

// 空字符串可清除备注或参数，未提交的字段保持原值
type tunnelEdit struct {
	ID      int     `json:"id"`
	Note    *string `json:"note"`
	IP      *string `json:"local_ip"`
	Port    *int    `json:"local_port"`
	Options *string `json:"options"`
}

// 仅提交用户改动的字段，不重启其他本机隧道
func (m *manager) handleEditTunnel(w http.ResponseWriter, r *http.Request) {
	var edit tunnelEdit
	if !decode(w, r, &edit) {
		return
	}
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	t, err := targetTunnel(r.Context(), cfg.Token, edit.ID)
	if err != nil {
		respond(w, nil, err)
		return
	}
	form, err := edit.form(t)
	if err != nil {
		respond(w, nil, err)
		return
	}
	var result struct{ Extra string }
	err = sakura(r.Context(), cfg.Token, "tunnel/edit", form, &result)
	if err == nil && edit.Options != nil {
		// 平台可能过滤当前协议不支持的参数
		if !slices.Equal(normalizedOptions(result.Extra), normalizedOptions(form.Get("extra"))) {
			err = errors.New("平台返回的额外参数与提交内容不同，请刷新后核对")
		}
	}
	respond(w, true, err)
}

// 云端会调整空格和顺序，逐项比较以确认隐藏的参数也得到保留
func normalizedOptions(extra string) []string {
	var lines []string
	for line := range strings.SplitSeq(extra, "\n") {
		key, value, ok := strings.Cut(line, "=")
		if ok {
			lines = append(lines, strings.TrimSpace(key)+"="+strings.TrimSpace(value))
		}
	}
	slices.Sort(lines)
	return lines
}

// v4 编辑接口不接受名称、协议、节点和公网端口
func (edit tunnelEdit) form(t tunnel) (url.Values, error) {
	if t.Locks.Edit {
		return nil, errors.New("该隧道已锁定编辑")
	}
	form := url.Values{"id": {strconv.Itoa(t.ID)}}
	if edit.Note != nil {
		form.Set("note", *edit.Note)
	}
	if t.Type == "wol" && (edit.IP != nil || edit.Port != nil) {
		return nil, errors.New("WOL 隧道没有本地转发地址")
	}
	if edit.IP != nil {
		ip := strings.TrimSpace(*edit.IP)
		if ip == "" || strings.ContainsAny(ip, " \t\r\n/") {
			return nil, errors.New("请填写本地 IP 或主机名")
		}
		form.Set("local_ip", ip)
	}
	if edit.Port != nil {
		if *edit.Port < 1 || *edit.Port > 65535 {
			return nil, errors.New("本地端口应在 1 至 65535 之间")
		}
		form.Set("local_port", strconv.Itoa(*edit.Port))
	}
	if edit.Options != nil {
		visible, invalid := splitOptions(*edit.Options)
		if invalid != "" {
			return nil, errors.New("额外参数格式错误或包含不支持的参数，请按每行一项填写")
		}
		_, hidden := splitOptions(t.Extra)
		form.Set("extra", strings.Trim(hidden+"\n"+visible, "\n"))
	}
	if len(form) == 1 {
		return nil, errors.New("没有需要保存的更改")
	}
	return form, nil
}

// 认证密码、请求头和未知参数只在服务端保留
func splitOptions(extra string) (string, string) {
	var visible, hidden []string
	for line := range strings.SplitSeq(extra, "\n") {
		line = strings.TrimSuffix(line, "\r")
		if strings.TrimSpace(line) == "" {
			continue
		}
		key, value, _ := strings.Cut(line, "=")
		key = strings.ToLower(strings.TrimSpace(key))
		value = strings.TrimSpace(value)
		switch key {
		case "auto_https", "auto_https_mode", "auto_https_policy", "auto_https_no_proto_headers",
			"auto_https_error_code", "auto_https_error_mime", "auto_https_verify_client", "force_https",
			"plugin_host_header_rewrite", "bandwidth_limit", "minecraft_detect", "no_budp2", "from_ip", "from_if",
			"blacklist_ip", "whitelist_ip", "auth_mode", "auth_time", "local_access", "local_access_addr":
			if value != "" && !strings.ContainsRune(value, '\r') {
				visible = append(visible, key+" = "+value)
				continue
			}
		}
		hidden = append(hidden, line)
	}
	return strings.Join(visible, "\n"), strings.Join(hidden, "\n")
}

// 迁移是独立的云端操作，目标节点资格由 SakuraFrp 校验
func (m *manager) handleMigrateTunnel(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID   int
		Node *int
	}
	if !decode(w, r, &body) {
		return
	}
	if body.Node == nil || *body.Node < 0 {
		http.Error(w, "请选择目标节点", 400)
		return
	}
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	t, err := targetTunnel(r.Context(), cfg.Token, body.ID)
	if err != nil {
		respond(w, nil, err)
		return
	}
	if t.Locks.Migrate {
		http.Error(w, "该隧道已锁定迁移", 400)
		return
	}
	if t.Node == *body.Node {
		http.Error(w, "请选择其他节点", 400)
		return
	}
	form := url.Values{"id": {strconv.Itoa(t.ID)}, "node": {strconv.Itoa(*body.Node)}}
	respond(w, true, sakura(r.Context(), cfg.Token, "tunnel/migrate", form, nil))
}
