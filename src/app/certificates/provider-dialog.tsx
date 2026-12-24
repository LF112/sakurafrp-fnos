import { useState } from "react"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Plus } from "lucide-react"
import { usePost, type Provider, type Run } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { Secret } from "../secret"
import { dnsPodKinds, providerKinds } from "./provider-kinds"

interface Props {
  provider?: Provider // 已保存的服务商
  onRun: Run // 保存设置
}

// 每种认证方式对应的标识和密钥
const fields: Record<string, [string, string]> = {
  Cloudflare: ["", "API Token"],
  "阿里云": ["AccessKey ID", "AccessKey Secret"],
  "腾讯云": ["SecretId", "SecretKey"],
  DNSPod: ["Token ID", "Token"],
}

export function ProviderDialog({ provider, onRun }: Props) {
  const [kind, setKind] = useState(provider?.kind ?? "Cloudflare")
  const test = usePost("dns")
  const [access, secret] = fields[kind]
  const keep = provider?.kind === kind

  /**
   * 仅提交用户刚输入的凭据，原值由服务端保留
   * @param data 服务商表单
   */
  function credentials(data: FormData) {
    return { id: provider?.id, kind, access: data.get("access") ?? "", secret: data.get("secret") }
  }

  /**
   * 使用当前表单测试，不写入配置
   * @param data 待测试的凭据
   */
  async function handleTest(data: FormData) {
    await test.trigger({ action: "test", ...credentials(data) })
    return "测试通过，可读取域名"
  }

  /**
   * 同一账户可用于多个域名
   * @param data 服务商名称及凭据
   */
  async function handleSave(data: FormData) {
    await onRun("dns", { action: "save", name: data.get("name"), ...credentials(data) }, "已保存 DNS 服务商")
  }

  return (
    <ActionDialog title={provider ? "编辑服务商 · " + provider.name : "添加 DNS 服务商"}
      trigger={provider ? "编辑" : <><Plus size={16}/>添加</>} className={provider ? "link" : "primary"}
      description="申请证书需要 DNS 记录编辑权限，测试仅读取域名列表"
      submit="保存" onSubmit={handleSave} onTest={handleTest} onOpen={() => setKind(provider?.kind ?? "Cloudflare")}>
      <Field name="name"><FieldLabel>名称</FieldLabel><Input required defaultValue={provider?.name} placeholder="如 个人账户" /></Field>
      {provider && !(provider.kind in dnsPodKinds) ? <span className="muted">类型　{providerKinds[kind]}</span> :
        <Choice label="类型" name="kind" items={provider ? dnsPodKinds : providerKinds} initial={kind} onChange={setKind} />}
      {kind === "腾讯云" && <small>请使用腾讯云 API 密钥，AppID 不能代替 SecretId</small>}
      {kind === "DNSPod" && <small>仅支持主账号，ID 和 Token 分开填写</small>}
      {access && <Secret key={kind + "-id"} name="access" label={access} optional={keep} />}
      <Secret key={kind} name="secret" label={secret} optional={keep} />
    </ActionDialog>
  )
}
