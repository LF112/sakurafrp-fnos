package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// 创建和编辑共用转发配置，编辑时用空字符串清除备注或参数
type tunnelFields struct {
	Note    *string `json:"note"`
	IP      *string `json:"local_ip"`
	Port    *int    `json:"local_port"`
	Options *string `json:"options"`
	Access  *string `json:"access"`
}

// 与官方面板的创建规则一致，既有名称不受影响
var tunnelName = regexp.MustCompile(`^[A-Za-z0-9_]{3,20}$`)

type tunnelCreate struct {
	Name   string      `json:"name"`
	Type   string      `json:"type"`
	Node   *int        `json:"node"`
	Remote string      `json:"remote"`
	Batch  []companion `json:"batch"`
	tunnelFields
}

// 附加隧道共用主隧道的节点、地址和备注，公网端口由首条结果确定
type companion struct {
	Name   string `json:"name"`
	Type   string `json:"type"`
	Offset int    `json:"offset"`
	Port   int    `json:"local_port"`
}

type createdTunnel struct {
	ID     int    `json:"id"`
	Name   string `json:"name"`
	Remote string `json:"remote"`
}

// 创建只写入云端，由用户在列表中选择是否在本机运行
func (m *manager) handleCreateTunnel(w http.ResponseWriter, r *http.Request) {
	var body tunnelCreate
	if !decode(w, r, &body) {
		return
	}
	forms, err := body.forms()
	if err != nil {
		respond(w, nil, err)
		return
	}
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	result, err := body.create(r.Context(), cfg.Token, forms)
	respond(w, result, err)
}

// 平台逐条分配端口，首条失败时允许修正表单，部分成功时返回已创建记录
func (body tunnelCreate) create(ctx context.Context, token string, forms []url.Values) (interface{}, error) {
	var created []createdTunnel
	var base int
	for i, form := range forms {
		var result createdTunnel
		var err error
		if i > 0 {
			port := base + body.Batch[i-1].Offset
			if base == 0 || port > 65535 {
				err = errors.New("主隧道未返回可用的连续公网端口")
			} else {
				form.Set("remote", strconv.Itoa(port))
			}
		}
		if err == nil {
			err = sakura(ctx, token, "tunnels", form, &result)
		}
		if err != nil {
			if i == 0 {
				return nil, err
			}
			var remaining []string
			for _, pending := range forms[i:] {
				remaining = append(remaining, pending.Get("name"))
			}
			return map[string]interface{}{
				"created": created,
				"warning": fmt.Sprintf("未完成 %s，请核对列表后再补建：%s", strings.Join(remaining, "、"), err),
			}, nil
		}
		if len(forms) == 1 {
			return result, nil
		}
		if result.Remote == "" {
			result.Remote = form.Get("remote")
		}
		if i == 0 {
			base, _ = strconv.Atoi(result.Remote)
		}
		created = append(created, result)
	}
	return map[string]interface{}{"created": created}, nil
}

// 写入前校验整批端口和协议，避免因表单错误留下半批隧道
func (body tunnelCreate) forms() ([]url.Values, error) {
	main, err := body.form()
	if err != nil {
		return nil, err
	}
	forms := []url.Values{main}
	used := map[string]bool{}
	for _, item := range body.Batch {
		key := item.Type + strconv.Itoa(item.Offset)
		if body.Type != "tcp" || used[key] || !slices.Contains([]string{"udp0", "tcp1", "tcp2", "udp2"}, key) {
			return nil, errors.New("请选择有效的附加隧道组合")
		}
		used[key] = true
		next := body
		next.Name, next.Type, next.Port = item.Name, item.Type, &item.Port
		if item.Type == "udp" {
			// UDP 仅沿用双方均支持的参数，不能静默丢弃访问认证
			for _, line := range normalizedOptions(main.Get("extra")) {
				option, _, _ := strings.Cut(line, "=")
				if !slices.Contains([]string{"bandwidth_limit", "blacklist_ip", "whitelist_ip"}, option) {
					return nil, errors.New("附加 UDP 仅支持带宽限制和 IP 访问控制，其他配置请分开创建")
				}
			}
		}
		if port := main.Get("remote"); port != "" {
			base, _ := strconv.Atoi(port)
			next.Remote = strconv.Itoa(base + item.Offset)
		}
		form, err := next.form()
		if err != nil {
			return nil, fmt.Errorf("%s：%w", item.Name, err)
		}
		forms = append(forms, form)
	}
	return forms, nil
}

// HTTP(S) 使用绑定域名，端口留空时由平台分配
func (body tunnelCreate) form() (url.Values, error) {
	name := strings.TrimSpace(body.Name)
	if !tunnelName.MatchString(name) {
		return nil, errors.New("隧道名称应为 3 至 20 位字母、数字或下划线")
	}
	if body.Node == nil || *body.Node < 0 {
		return nil, errors.New("请选择节点")
	}
	form := url.Values{"name": {name}, "node": {strconv.Itoa(*body.Node)}, "type": {body.Type}}
	remote := strings.TrimSpace(body.Remote)
	switch body.Type {
	case "http", "https":
		domains := strings.Split(strings.ToLower(remote), ",")
		if len(domains) > 3 {
			return nil, errors.New("最多绑定 3 个域名")
		}
		for i, domain := range domains {
			domains[i] = strings.TrimSpace(domain)
			if !domainPattern.MatchString(domains[i]) {
				return nil, errors.New("请填写有效的绑定域名，多个域名用英文逗号分隔")
			}
		}
		form.Set("remote", strings.Join(domains, ","))
	case "tcp", "udp", "etcp", "eudp":
		if remote != "" {
			port, err := strconv.Atoi(remote)
			if err != nil || port < 1 || port > 65535 {
				return nil, errors.New("公网端口应在 1 至 65535 之间")
			}
			form.Set("remote", strconv.Itoa(port))
		}
	case "wol":
		if remote != "" {
			return nil, errors.New("WOL 隧道没有公网端口")
		}
	default:
		return nil, errors.New("不支持的隧道协议")
	}
	if body.Type != "wol" && (body.IP == nil || body.Port == nil) {
		return nil, errors.New("请填写本地地址和端口")
	}
	return form, body.fill(form, body.Type, "")
}

type tunnelEdit struct {
	ID int `json:"id"`
	tunnelFields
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
	if err == nil && form.Has("extra") {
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
	if err := edit.fill(form, t.Type, t.Extra); err != nil {
		return nil, err
	}
	if len(form) == 1 {
		return nil, errors.New("没有需要保存的更改")
	}
	return form, nil
}

// 只写入提交过的字段，更新额外参数时合并云端隐藏项
func (fields tunnelFields) fill(form url.Values, protocol, extra string) error {
	if fields.Note != nil {
		form.Set("note", *fields.Note)
	}
	if protocol == "wol" && (fields.IP != nil || fields.Port != nil) {
		return errors.New("WOL 隧道没有本地转发地址")
	}
	if fields.IP != nil {
		ip := strings.TrimSpace(*fields.IP)
		if ip == "" || strings.ContainsAny(ip, " \t\r\n/") {
			return errors.New("请填写本地 IP 或主机名")
		}
		form.Set("local_ip", ip)
	}
	if fields.Port != nil {
		if *fields.Port < 1 || *fields.Port > 65535 {
			return errors.New("本地端口应在 1 至 65535 之间")
		}
		form.Set("local_port", strconv.Itoa(*fields.Port))
	}
	if fields.Options == nil && fields.Access == nil {
		return nil
	}
	key := accessKey(protocol)
	visible, hidden, access := splitOptions(extra, key)
	if fields.Options != nil {
		var invalid string
		visible, invalid, _ = splitOptions(*fields.Options, "")
		if invalid != "" {
			return errors.New("额外参数格式错误或包含不支持的参数，请按每行一项填写")
		}
	}
	// 未提交保留，显式提交空串才清除，TOTP 等其他认证参数始终保留
	if fields.Access != nil {
		if key == "" {
			return errors.New("此协议不支持访问密码")
		}
		if strings.ContainsAny(*fields.Access, "\r\n") || strings.TrimSpace(*fields.Access) != *fields.Access {
			return errors.New("访问密码不能包含换行或首尾空格")
		}
		access = ""
		if *fields.Access != "" {
			access = key + " = " + *fields.Access
		}
	}
	private := strings.Trim(hidden+"\n"+access, "\n")
	form.Set("extra", strings.Trim(private+"\n"+visible, "\n"))
	return nil
}

// 唤醒密码与穿透访问认证使用不同配置项
func accessKey(protocol string) string {
	switch protocol {
	case "wol":
		return "password"
	case "tcp", "https", "etcp":
		return "auth_pass"
	}
	return ""
}

// 认证密码、请求头和未知参数只在服务端保留
func splitOptions(extra, secretKey string) (string, string, string) {
	var visible, hidden []string
	var access string
	for line := range strings.SplitSeq(extra, "\n") {
		line = strings.TrimSuffix(line, "\r")
		if strings.TrimSpace(line) == "" {
			continue
		}
		key, value, _ := strings.Cut(line, "=")
		key = strings.ToLower(strings.TrimSpace(key))
		value = strings.TrimSpace(value)
		if secretKey != "" && key == secretKey {
			access = line
			continue
		}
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
	return strings.Join(visible, "\n"), strings.Join(hidden, "\n"), access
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

// 三项操作锁相互独立，显式传入 false 表示解除对应的锁
func (m *manager) handleLockTunnel(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ID                    int
		Edit, Migrate, Delete *bool
	}
	if !decode(w, r, &body) {
		return
	}
	if body.ID <= 0 {
		http.Error(w, "隧道 ID 无效", 400)
		return
	}
	form := url.Values{"id": {strconv.Itoa(body.ID)}}
	for key, value := range map[string]*bool{"edit": body.Edit, "migrate": body.Migrate, "delete": body.Delete} {
		if value != nil {
			form.Set(key, strconv.FormatBool(*value))
		}
	}
	if len(form) == 1 {
		http.Error(w, "请选择要更改的操作锁", 400)
		return
	}
	cfg, err := readSettings()
	if err != nil {
		respond(w, nil, err)
		return
	}
	respond(w, true, sakura(r.Context(), cfg.Token, "tunnel/lock", form, nil))
}

// 平台确认删除后再移除本机自启，避免删除失败时中断其他隧道
func (m *manager) handleDeleteTunnel(w http.ResponseWriter, r *http.Request) {
	var body struct{ ID int }
	if !decode(w, r, &body) {
		return
	}
	if body.ID <= 0 {
		http.Error(w, "隧道 ID 无效", 400)
		return
	}
	m.Lock()
	defer m.Unlock()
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
	if t.Locks.Delete {
		http.Error(w, "该隧道已锁定删除", 400)
		return
	}
	var result struct{ Deleted, Failed []int }
	form := url.Values{"ids": {strconv.Itoa(t.ID)}}
	if err = sakura(r.Context(), cfg.Token, "tunnel/delete", form, &result); err != nil {
		respond(w, nil, err)
		return
	}
	var warnings []string
	// v4 的 failed 表示已删除，但节点未能踢下线
	if slices.Contains(result.Failed, t.ID) {
		warnings = append(warnings, "节点未能断开现有连接，请检查运行该隧道的客户端")
	} else if !slices.Contains(result.Deleted, t.ID) {
		http.Error(w, "平台未确认删除，请刷新隧道列表", 400)
		return
	}
	local := slices.Contains(cfg.Tunnels, t.ID)
	if m.child != nil {
		if current := m.child.tunnels[int32(t.ID)]; current != nil {
			local = current.Enabled
		}
	}
	if local {
		if err = m.setAutoStart(r.Context(), t.ID, false); err != nil {
			warnings = append(warnings, "移出本机自启失败："+err.Error())
		}
	}
	respond(w, map[string]string{"warning": strings.Join(warnings, "，")}, nil)
}
