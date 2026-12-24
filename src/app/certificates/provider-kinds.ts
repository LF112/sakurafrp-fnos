// 保留已有的腾讯云配置标识，编辑时可切换认证方式
export const dnsPodKinds = { "腾讯云": "腾讯云 DNSPod · API 3.0", DNSPod: "DNSPod Token" }

// 表单、服务商列表和证书申请使用相同名称
export const providerKinds: Record<string, string> = { Cloudflare: "Cloudflare", "阿里云": "阿里云 DNS", ...dnsPodKinds }
