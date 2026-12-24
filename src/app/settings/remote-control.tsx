import { useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { ExternalLink, Eye, EyeOff, Settings2, ShieldCheck } from "lucide-react"
import { type Run, type State, usePost } from "../api"
import { ActionDialog } from "../action-dialog"
import { Secret } from "../secret"

interface Props {
  state: State // 启动器和密码保存状态
  onRun: Run // 更新远程控制配置
}

type Kind = "remote" | "webui"

interface Revealed {
  kind: Kind // 当前查看的密码类型
  value: string // 仅在用户查看时保留
}

export function RemoteControl({ state, onRun }: Props) {
  const { remote_management: enabled, webui_port: port } = state.settings
  const { remote_management_allow_config: config, remote_management_allow_update: update } = state.settings
  const [shown, setShown] = useState<Revealed>()
  const [error, setError] = useState("")
  const reveal = usePost("password")

  useEffect(() => {
    if (!shown) return
    const handleHide = () => setShown(undefined)
    const timer = window.setTimeout(handleHide, 30000)
    document.addEventListener("visibilitychange", handleHide)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", handleHide)
    }
  }, [shown])

  /**
   * 查看时单独请求，不将明文写入共享状态
   * @param kind 远程控制或官方 Web UI 密码
   */
  async function handleReveal(kind: Kind) {
    setError("")
    setShown(undefined)
    if (shown?.kind === kind) return
    try {
      const response = await reveal.trigger({ kind })
      setShown({ kind, value: await response.json() })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "读取密码失败")
    }
  }

  /**
   * 留空时由启动器保留原有密钥
   * @param data 远程控制配置
   */
  async function handleSave(data: FormData) {
    await onRun("remote", {
      enabled: data.has("enabled"),
      password: data.get("password"),
      remember: data.has("remember"),
    }, "远程控制设置已保存")
  }

  /**
   * 修改权限会重启运行中的启动器，和密码设置分开保存
   * @param data 本机允许的远程操作
   */
  async function handlePermissions(data: FormData) {
    const allowConfig = data.has("allowConfig")
    const allowUpdate = data.has("allowUpdate")
    if (allowConfig === config && allowUpdate === update) return
    await onRun("remote/permissions", { allowConfig, allowUpdate }, "远程操作权限已保存")
  }

  return <>
    <div className="flex items-center justify-between">
      <h2>远程控制 <span className={enabled ? "online" : "muted"}><i className="dot"/>{enabled ? "已开启" : "未开启"}</span></h2>
      <a href="https://www.natfrp.com/remote/v2" target="_blank" rel="noreferrer" className="flex items-center gap-1">官方面板<ExternalLink size={14}/></a>
    </div>
    <div className="remote-access">
      {(["remote", "webui"] as const).map(kind => {
        const remote = kind === "remote"
        const label = remote ? "远程控制密码" : "官方 Web UI 密码"
        const available = remote ? state.remoteSaved : state.webuiConfigured
        const visible = available && shown?.kind === kind
        return <div key={kind}>
          <div>
            <strong>{label}</strong>
            {visible ? <code data-agent-hidden>{shown.value}</code> :
              <small>{available ? "••••••••" : remote && state.remoteConfigured ? "仅有密钥，重新设置并勾选保存后可查看" : "未设置"}</small>}
          </div>
          {available && <Button className="link" disabled={reveal.isMutating} aria-label={(visible ? "隐藏" : "查看") + label}
            data-agent-confirm={visible ? undefined : "显示" + label} onClick={() => handleReveal(kind)}>
            {visible ? <><EyeOff size={16}/>隐藏</> : <><Eye size={16}/>查看</>}
          </Button>}
        </div>
      })}
    </div>
    {error && <p className="alert" role="alert">{error}</p>}
    <span className="muted">官方 Web UI 端口　{port > 0 ? port : "未开启"}</span>
    <div className="actions">
      {state.pid ? <ActionDialog title="远程控制设置" trigger={<><Settings2 size={15}/>远程控制设置</>} submit="保存"
        description="关闭远程控制或更换密码会断开现有远程控制会话"
        onOpen={() => setShown(undefined)} onSubmit={handleSave}>
        <label className="flex items-center justify-between">启用远程控制
          <Switch name="enabled" defaultChecked={enabled}><SwitchThumb/></Switch>
        </label>
        <Secret name="password" label="远程控制密码" optional={state.remoteConfigured}/>
        <small>至少 8 个字符，与官方 Web UI 密码相互独立</small>
        <label className="flex items-center gap-2">
          <Checkbox name="remember" defaultChecked={state.remoteSaved}><CheckboxIndicator/></Checkbox>
          保存密码供管理员查看
        </label>
        <small>勾选后在本机明文保存，取消勾选会删除此副本</small>
      </ActionDialog> : <span className="muted">启动后可修改远程控制设置</span>}
      <ActionDialog title="远程操作权限" trigger={<><ShieldCheck size={15}/>远程操作权限</>}
        description={state.pid ? "修改权限会重启启动器，所有本机隧道会短暂断开" : "权限将在下次启动时生效"}
        submit={state.pid ? "保存并重启" : "保存"} onOpen={() => setShown(undefined)} onSubmit={handlePermissions}>
        <label className="option-switch">允许远程修改启动器配置
          <Switch name="allowConfig" defaultChecked={config}><SwitchThumb/></Switch>
        </label>
        <label className="option-switch">允许远程执行更新
          <Switch name="allowUpdate" defaultChecked={update}><SwitchThumb/></Switch>
        </label>
      </ActionDialog>
    </div>
  </>
}
