import { Button } from "@ui-sdk/react/button"
import { Globe, Trash2 } from "lucide-react"
import { usePost, type Provider, type Run } from "../api"
import { ActionDialog } from "../action-dialog"
import { ProviderDialog } from "./provider-dialog"
import { providerKinds } from "./provider-kinds"

interface Props {
  provider: Provider // 已添加的服务商
  count: number // 关联的续期任务数
  onRun: Run // 管理操作
}

export function ProviderRow({ provider, count, onRun }: Props) {
  const test = usePost("dns")

  // 通过标识测试已保存的凭据
  async function handleTest() {
    await test.trigger({ action: "test", id: provider.id }, { throwOnError: false })
  }

  /**
   * 更新凭据后清除上次的测试结果
   * @param path 服务商接口
   * @param data 服务商表单
   * @param message 保存成功提示
   */
  async function handleSave(path: string, data: object, message: string) {
    await onRun(path, data, message)
    test.reset()
  }

  return (
    <section className="cert">
      <span className="resource-icon"><Globe size={20}/></span>
      <div className="grow min-w-0">
        <strong>{provider.name}</strong>
        <small>{providerKinds[provider.kind]}　·　{count} 个续期任务</small>
        {!test.isMutating && test.data && !test.error && <small role="status" className="online">测试通过，可读取域名</small>}
        {!test.isMutating && test.error && <small role="alert" className="warn">{test.error.message}</small>}
      </div>
      <div className="actions">
        <Button className="link" disabled={test.isMutating} onClick={handleTest}>{test.isMutating ? "测试中…" : "测试"}</Button>
        <ProviderDialog provider={provider} onRun={handleSave}/>
        <ActionDialog title={"删除服务商 · " + provider.name} className="icon-button" trigger={<Trash2 size={16}/>}
          description="将移除此服务商及其凭据，已签发的证书会保留" submit="删除"
          onSubmit={() => onRun("dns", { action: "delete", id: provider.id }, "已删除 DNS 服务商")}/>
      </div>
    </section>
  )
}
