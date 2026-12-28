import { useState, type ReactNode, type SubmitEvent } from "react"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { PageHeader } from "../page-header"
import { Button } from "@ui-sdk/react/button"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Download, UploadCloud } from "lucide-react"
import { usePost, type Run, type State } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { ask } from "../confirm-dialog"
import { Secret } from "../secret"
import { Upload } from "../upload"
import { download } from "../download"
import { RemoteControl } from "./remote-control"
import { Preferences } from "./preferences"

interface Props {
  state: State // 当前配置
  refresh: ReactNode // 刷新入口
  onConnected: () => void // 首次连接后选择账户隧道
  onRun: Run // 管理操作
}

// 官方启动器支持自动选择和十种手动连接模式
const strategies = Object.fromEntries(Array.from({ length: 11 }, (_, value) => [value, value ? "模式 " + value : "自动"]))

export function Settings({ state, onRun, refresh, onConnected }: Props) {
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
        bypassProxy: cfg.customProxy ? undefined : data.has("bypassProxy"), autoUpdate: data.has("autoUpdate"),
      }, "设置已保存")
      form.reset()
      if (!state.configured) {
        onConnected()
      }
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
    download(await response.blob(), "age")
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
    <Tabs defaultValue="connection" className="workspace">
      <PageHeader title="设置" refresh={refresh}/>
      <div className="view-bar"><TabsList className="subnav settings-nav" aria-label="设置分组">
        <TabsTab value="connection">连接设置</TabsTab>
        <TabsTab value="remote">远程控制</TabsTab>
        <TabsTab value="backup">备份与恢复</TabsTab>
        <TabsTab value="preferences">偏好与关于</TabsTab>
      </TabsList></div>
      <TabsPanel value="connection"><section className="settings">
        <h2>账户与连接</h2>
        <form className="fields" key={[cfg.frpc_log_level, cfg.frpc_force_tls, cfg.frpc_traffic_opt, cfg.bypassProxy, cfg.autoUpdate, state.configured].join("-")} onSubmit={handleSave}>
          <Secret name="token" label="SakuraFrp 访问密钥" optional={state.configured}/>
          {state.configured ? <small>更换密钥后需重新选择本机自启隧道</small> :
            <small>从 <a href="https://www.natfrp.com/user/" target="_blank" rel="noreferrer">SakuraFrp 官方面板</a> 复制访问密钥，保存后选择隧道</small>}
          <Choice label="日志级别" name="level" initial={cfg.frpc_log_level} items={{ error: "错误", warn: "警告", info: "信息", debug: "调试", trace: "跟踪" }}/>
          <Choice label="连接优化策略" name="trafficOpt" initial={String(cfg.frpc_traffic_opt)} items={strategies}/>
          <small>建议保持自动，手动模式仅用于排查连接问题</small>
          <label className="option-switch">强制 TLS 加密
            <Switch name="tls" defaultChecked={cfg.frpc_force_tls}><SwitchThumb/></Switch>
          </label>
          <label className="option-switch">绕过系统代理
            <Switch name="bypassProxy" disabled={cfg.customProxy} defaultChecked={cfg.bypassProxy}><SwitchThumb/></Switch>
          </label>
          {cfg.customProxy && <small>启动器已使用自定义代理，无法在这里切换</small>}
          <label className="option-switch">启动器自动下载更新
            <Switch name="autoUpdate" defaultChecked={cfg.autoUpdate}><SwitchThumb/></Switch>
          </label>
          {error && <p role="alert" className="alert">{error}</p>}
          <Button type="submit" className="primary justify-self-start" disabled={saving} data-agent-confirm="修改启动器配置">{saving ? "保存中…" : "保存设置"}</Button>
        </form>
      </section></TabsPanel>
      <TabsPanel value="remote"><section className="settings"><RemoteControl key={state.pid} state={state} onRun={onRun}/></section></TabsPanel>
      <TabsPanel value="backup"><section className="settings">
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
      </section></TabsPanel>
      <TabsPanel value="preferences"><Preferences settings={cfg}/></TabsPanel>
    </Tabs>
  )
}
