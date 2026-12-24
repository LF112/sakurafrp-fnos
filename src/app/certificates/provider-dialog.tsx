import { useState } from "react"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Plus } from "lucide-react"
import { request, type Provider, type Run } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { Secret } from "../secret"

interface Props {
  provider?: Provider // 编辑时保留原服务商类型
  onRun: Run // 保存设置
}

// 与后端支持的 DNS-01 验证方式一致
const kinds = { Cloudflare: "Cloudflare", "阿里云": "阿里云 DNS", "腾讯云": "腾讯云 DNSPod" }

export function ProviderDialog({ provider, onRun }: Props) {
  const [kind, setKind] = useState(provider?.kind ?? "Cloudflare")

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
    await request("dns", { action: "test", ...credentials(data) })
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
      submit="保存" onSubmit={handleSave} onTest={handleTest}>
      <Field name="name"><FieldLabel>名称</FieldLabel><Input required defaultValue={provider?.name} placeholder="如 个人账户" /></Field>
      {provider ? <span className="muted">类型　{provider.kind}</span> :
        <Choice label="类型" name="kind" items={kinds} initial={kind} onChange={setKind} />}
      {kind !== "Cloudflare" && <Secret key={kind + "-id"} name="access" label={kind === "阿里云" ? "AccessKey ID" : "SecretId"} optional={!!provider} />}
      <Secret key={kind} name="secret" label={kind === "Cloudflare" ? "API Token" : kind === "阿里云" ? "AccessKey Secret" : "SecretKey"} optional={!!provider} />
    </ActionDialog>
  )
}
