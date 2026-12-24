import { useState, type SubmitEvent } from "react"
import { Button } from "@ui-sdk/react/button"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Download, UploadCloud } from "lucide-react"
import { usePost, type Run, type State } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { ask } from "../confirm-dialog"
import { Secret } from "../secret"
import { Upload } from "../upload"
import { RemoteControl } from "./remote-control"

interface Props {
  state: State // 当前配置
  onRun: Run // 管理操作
}

// 官方启动器支持自动选择和十种手动连接模式
const strategies = Object.fromEntries(Array.from({ length: 11 }, (_, value) => [value, value ? "模式 " + value : "自动"]))

export function Settings({ state, onRun }: Props) {
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const backup = usePost("backup")
  const cfg = state.settings

  /**
   * 修改访问密钥后重新选择本机隧道
   * @param event 设置表单事件
   */
  async function handleSave(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const token = String(data.get("token")).trim()
    if (state.pid && token && !await ask({
      title: "保存设置并重启启动器？",
      description: "所有本机隧道会短暂断开，更换密钥后需重新选择自启隧道",
      action: "保存并重启",
    })) return
    setSaving(true)
    setError("")
    try {
      await onRun("settings", {
        token, level: data.get("level"), tls: data.has("tls"), trafficOpt: Number(data.get("trafficOpt")),
      }, "设置已保存")
      form.reset()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "保存失败")
    } finally {
      setSaving(false)
    }
  }

  /**
   * 下载服务端加密的配置包
   * @param data 备份密码
   */
  async function handleBackup(data: FormData) {
    const response = await backup.trigger({ password: data.get("password") })
    const url = URL.createObjectURL(await response.blob())
    const link = document.createElement("a")
    link.href = url
    link.download = "sakurafrp-" + new Date().toISOString().slice(0, 10) + ".age"
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  /**
   * 在服务端校验归档后恢复
   * @param data 备份文件和解密密码
   */
  async function handleRestore(data: FormData) {
    const file = data.get("archive")
    if (!(file instanceof File && file.size)) {
      throw new Error("请选择备份文件")
    }
    await onRun("restore", { password: data.get("password"), content: await file.text() }, "配置已恢复")
  }

  return (
    <div className="settings">
      <h2>连接设置</h2>
      <form className="fields" key={[cfg.frpc_log_level, cfg.frpc_force_tls, cfg.frpc_traffic_opt, state.configured].join("-")} onSubmit={handleSave}>
        <Secret name="token" label="SakuraFrp 访问密钥" optional={state.configured}/>
        <small>更换密钥后需重新选择本机自启隧道</small>
        <Choice label="日志级别" name="level" initial={cfg.frpc_log_level} items={{ error: "错误", warn: "警告", info: "信息", debug: "调试", trace: "跟踪" }}/>
        <Choice label="连接优化策略" name="trafficOpt" initial={String(cfg.frpc_traffic_opt)} items={strategies}/>
        <small>建议保持自动，手动模式仅用于排查连接问题</small>
        <label className="flex items-center justify-between">强制 TLS 加密
          <Switch name="tls" defaultChecked={cfg.frpc_force_tls}><SwitchThumb/></Switch>
        </label>
        {error && <p role="alert" className="alert">{error}</p>}
        <Button type="submit" className="primary justify-self-start" disabled={saving} data-agent-confirm="修改启动器配置">{saving ? "保存中…" : "保存设置"}</Button>
      </form>
      <hr/>
      <RemoteControl key={state.pid} state={state} onRun={onRun}/>
      <hr/>
      <h2>备份与恢复</h2>
      <p>包含启动器设置、证书、私钥、DNS 凭据和续期任务</p>
      <div className="actions">
        {state.configured && <ActionDialog trigger={<><Download size={16}/>备份</>} title="备份配置" submit="下载备份"
          description="请设置至少 8 个字符的备份密码，并妥善保管" onSubmit={handleBackup}>
          <Secret name="password" label="备份密码" />
        </ActionDialog>}
        <ActionDialog trigger={<><UploadCloud size={16}/>恢复</>} title="恢复配置" submit="确认恢复"
          description="覆盖现有配置、DNS 服务商、续期任务和同名证书，运行中的启动器会重启" onSubmit={handleRestore}>
          <Upload name="archive" label="选择备份 (.age)" accept=".age"/>
          <Secret name="password" label="备份密码"/>
        </ActionDialog>
      </div>
      <hr/>
      <h2>服务信息</h2>
      <div className="details">
        <span>frpc</span><span>{cfg.last_frpc_version || "—"}</span>
        <span>启动器</span><span>{cfg.version || "3.1.9"}</span>
      </div>
    </div>
  )
}
