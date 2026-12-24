package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/go-acme/lego/v4/challenge/dns01"
)

// 传统 API 的数字字段可能以字符串返回，忽略包含账户信息的其他字段
type dnsPodResponse struct {
	Status  struct{ Code json.Number }
	Domains []json.RawMessage
	Record  struct{ ID json.Number }
}

// 只在发往 DNSPod 的表单中组合 ID 和 Token
func (p dnsProvider) dnsPodRequest(ctx context.Context, action string, form url.Values) (dnsPodResponse, error) {
	var result dnsPodResponse
	form.Set("login_token", p.Access+","+p.Secret)
	form.Set("format", "json")
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://dnsapi.cn/"+action, strings.NewReader(form.Encode()))
	if err != nil {
		return result, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", "SakuraFrp-fnOS/1.1 (+https://github.com/LF112/sakurafrp-fnos)")
	resp, err := (&http.Client{Timeout: 30 * time.Second}).Do(req)
	if err != nil {
		if errors.Is(err, context.DeadlineExceeded) {
			return result, errors.New("连接 DNSPod 超时，请检查网络")
		}
		return result, errors.New("无法连接 DNSPod，请检查网络")
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return result, fmt.Errorf("DNSPod 请求失败，HTTP %d", resp.StatusCode)
	}
	if json.NewDecoder(resp.Body).Decode(&result) != nil || result.Status.Code == "" {
		return result, errors.New("DNSPod 响应无效")
	}
	switch result.Status.Code {
	case "1":
		return result, nil
	case "-1":
		return result, errors.New("DNSPod 认证失败，请检查主账号的 ID 和 Token")
	case "-7":
		return result, errors.New("当前账号无权调用 DNSPod 接口")
	case "-2", "-8":
		return result, errors.New("DNSPod 请求次数超限，请稍后再试")
	case "85":
		return result, errors.New("飞牛的出口 IP 不在 DNSPod 允许的登录区域内")
	case "9":
		return result, errNoDomains
	}
	return result, fmt.Errorf("DNSPod %s 失败，错误码 %s", action, result.Status.Code)
}

// 每个签发任务只验证一个域名，保留本次创建的记录 ID 供清理
type dnsPodChallenge struct {
	provider       dnsProvider
	zone, recordID string
}

// 跟随验证域名的 CNAME，按实际托管区域写入 TXT
func (d *dnsPodChallenge) Present(domain, token, keyAuth string) error {
	info := dns01.GetChallengeInfo(domain, keyAuth)
	zone, err := dns01.FindZoneByFqdn(info.EffectiveFQDN)
	if err != nil {
		return err
	}
	sub, err := dns01.ExtractSubDomain(info.EffectiveFQDN, zone)
	if err != nil {
		return err
	}
	d.zone = dns01.UnFqdn(zone)
	resp, err := d.provider.dnsPodRequest(context.Background(), "Record.Create", url.Values{
		"domain": {d.zone}, "sub_domain": {sub}, "record_type": {"TXT"},
		"record_line": {"默认"}, "value": {info.Value}, "ttl": {"600"},
	})
	if err != nil {
		return err
	}
	d.recordID = resp.Record.ID.String()
	if d.recordID == "" {
		return errors.New("DNSPod 未返回验证记录 ID")
	}
	return nil
}

// 保留同名的其他验证记录
func (d *dnsPodChallenge) CleanUp(domain, token, keyAuth string) error {
	if d.recordID == "" {
		return nil
	}
	_, err := d.provider.dnsPodRequest(context.Background(), "Record.Remove", url.Values{
		"domain": {d.zone}, "record_id": {d.recordID},
	})
	return err
}
