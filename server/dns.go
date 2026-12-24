package main

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"maps"
	"net/http"
	"slices"
	"strings"
	"time"

	openapi "github.com/alibabacloud-go/darabonba-openapi/v2/client"
	"github.com/alibabacloud-go/tea/dara"
	alidns "github.com/go-acme/alidns-20150109/v4/client"
	dnspod "github.com/go-acme/tencentclouddnspod/v20210323"
	"github.com/tencentcloud/tencentcloud-sdk-go/tencentcloud/common"
	"github.com/tencentcloud/tencentcloud-sdk-go/tencentcloud/common/profile"
)

type dnsProvider struct {
	Name, Kind, Access, Secret string
}

type providerInfo struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Kind string `json:"kind"`
}

// 列表只提供选择和展示所需的信息
func (m *manager) providerList() []providerInfo {
	list := make([]providerInfo, 0, len(m.acme.Providers))
	for id, p := range m.acme.Providers {
		list = append(list, providerInfo{id, p.Name, p.Kind})
	}
	slices.SortFunc(list, func(a, b providerInfo) int { return strings.Compare(a.Name, b.Name) })
	return list
}

// 编辑时保留未重填的密钥，不允许跨服务商复用
func (m *manager) handleDNS(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Action, ID string
		dnsProvider
	}
	if !decode(w, r, &body) {
		return
	}
	m.Lock()
	if body.ID != "" {
		old, ok := m.acme.Providers[body.ID]
		if !ok || (body.Kind != "" && body.Kind != old.Kind) {
			m.Unlock()
			http.Error(w, "DNS 服务商不存在或类型不匹配", 400)
			return
		}
		body.Kind = old.Kind
		if body.Access == "" {
			body.Access = old.Access
		}
		if body.Secret == "" {
			body.Secret = old.Secret
		}
	}
	if body.Action == "test" {
		m.Unlock()
		if !body.valid() {
			http.Error(w, "请填写完整的 DNS 凭据", 400)
			return
		}
		err := body.test(r.Context())
		respond(w, true, err)
		return
	}
	defer m.Unlock()
	next := m.acme
	next.Providers = maps.Clone(m.acme.Providers)
	switch body.Action {
	case "save":
		body.Name = strings.TrimSpace(body.Name)
		if body.Name == "" || !body.valid() {
			http.Error(w, "请填写名称和完整的 DNS 凭据", 400)
			return
		}
		for id, p := range next.Providers {
			if id != body.ID && strings.EqualFold(p.Name, body.Name) {
				http.Error(w, "服务商名称已存在", 400)
				return
			}
		}
		if body.ID == "" {
			body.ID = rand.Text()
		}
		next.Providers[body.ID] = body.dnsProvider
	case "delete":
		if body.ID == "" {
			http.Error(w, "请选择 DNS 服务商", 400)
			return
		}
		for domain, task := range next.Orders {
			if task.Provider == body.ID {
				http.Error(w, "请先关闭 "+domain+" 的自动续期", 409)
				return
			}
		}
		delete(next.Providers, body.ID)
	default:
		http.Error(w, "未知服务商操作", 400)
		return
	}
	err := next.save()
	if err == nil {
		m.acme = next
	}
	respond(w, true, err)
}

// Cloudflare 仅使用 API Token
func (p dnsProvider) valid() bool {
	switch p.Kind {
	case "Cloudflare":
		return p.Access == "" && strings.TrimSpace(p.Secret) != ""
	case "阿里云", "腾讯云":
		return strings.TrimSpace(p.Access) != "" && strings.TrimSpace(p.Secret) != ""
	}
	return false
}

// 只读查询域名列表，不创建 TXT 记录或向前端转发含凭据的 SDK 错误
func (p dnsProvider) test(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	failed := errors.New("查询失败，请检查 DNS 凭据、域名读取权限和网络连接")
	var visible bool
	switch p.Kind {
	case "Cloudflare":
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, "https://api.cloudflare.com/client/v4/zones?per_page=5", nil)
		if err != nil {
			return failed
		}
		req.Header.Set("Authorization", "Bearer "+p.Secret)
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			return failed
		}
		defer resp.Body.Close()
		var result struct {
			Success bool
			Result  []json.RawMessage
		}
		if resp.StatusCode != http.StatusOK || json.NewDecoder(resp.Body).Decode(&result) != nil || !result.Success {
			return failed
		}
		visible = len(result.Result) > 0
	case "阿里云":
		cfg := new(openapi.Config).SetRegionId("cn-hangzhou").SetAccessKeyId(p.Access).SetAccessKeySecret(p.Secret)
		client, err := alidns.NewClient(cfg)
		if err != nil {
			return failed
		}
		req := new(alidns.DescribeDomainsRequest).SetPageSize(1)
		resp, err := alidns.DescribeDomainsWithContext(ctx, client, req, &dara.RuntimeOptions{})
		if err != nil || resp.Body == nil {
			return failed
		}
		visible = dara.Int64Value(resp.Body.TotalCount) > 0
	case "腾讯云":
		cfg := profile.NewClientProfile()
		cfg.HttpProfile.Endpoint = "dnspod.tencentcloudapi.com"
		client, err := dnspod.NewClient(common.NewCredential(p.Access, p.Secret), "", cfg)
		if err != nil {
			return failed
		}
		req := dnspod.NewDescribeDomainListRequest()
		req.Limit = common.Int64Ptr(1)
		resp, err := dnspod.DescribeDomainListWithContext(ctx, client, req)
		if err != nil || resp.Response == nil {
			return failed
		}
		visible = len(resp.Response.DomainList) > 0
	}
	if !visible {
		return errors.New("未找到可访问的域名，请检查授权范围")
	}
	return nil
}
