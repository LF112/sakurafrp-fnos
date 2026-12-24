import { Button } from "@ui-sdk/react/button"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { ExternalLink, RefreshCw } from "lucide-react"
import { version } from "../../../package.json"
import { usePreferences } from "../preferences"
import { type State, useVersions } from "../api"

interface Props {
  settings: State["settings"] // 本机启动器与 frpc 版本
}

export function Preferences({ settings }: Props) {
  const { noteFirst, doubleStart, advanced, wrap, saved, change } = usePreferences()
  const { data, trigger, error, isMutating } = useVersions()
  const versions = [
    ["启动器", settings.version, data?.launcher],
    ["frpc", settings.last_frpc_version, data?.frpc],
  ] as const

  return <section className="settings">
    <div>
      <h2>操作偏好</h2>
      <small className={saved ? "" : "warn"}>{saved ? "仅在当前浏览器保存" : "浏览器存储不可用，偏好仅在当前窗口生效"}</small>
    </div>
    <label className="option-switch">优先显示隧道备注
      <Switch checked={noteFirst} onCheckedChange={value => change({ noteFirst: value })}><SwitchThumb/></Switch>
    </label>
    <label className="option-switch">双击启动本机隧道
      <Switch checked={doubleStart} onCheckedChange={value => change({ doubleStart: value })}><SwitchThumb/></Switch>
    </label>
    <label className="option-switch">日志自动换行
      <Switch checked={wrap} onCheckedChange={value => change({ wrap: value })}><SwitchThumb/></Switch>
    </label>
    <label className="option-switch">
      <span>专业用户模式<small>创建和编辑隧道时默认展开高级参数</small></span>
      <Switch checked={advanced} onCheckedChange={value => change({ advanced: value })}><SwitchThumb/></Switch>
    </label>
    <div className="about">
      <h2>关于 SakuraFrp for fnOS</h2>
      <div className="version-row">
        <span>应用版本</span><b>{version}</b>
        <a href="https://github.com/LF112/sakurafrp-fnos/releases" target="_blank" rel="noreferrer">发布记录<ExternalLink size={13}/></a>
      </div>
      {versions.map(([name, local, official]) => <div key={name} className="version-row">
        <span>{name}</span><b>{local || "待启动"}</b>
        {official && <span className={local === official ? "online" : "muted"}>{local === official ? "与官方一致" : "官方 " + official}</span>}
      </div>)}
      {error && <p className="alert" role="alert">{error.message}</p>}
      <div className="actions">
        <Button onClick={() => trigger(undefined, { throwOnError: false })} disabled={isMutating}>
          <RefreshCw size={14} className={isMutating ? "refreshing" : ""}/>{isMutating ? "正在检查…" : "检查官方版本"}
        </Button>
        <a href="https://doc.natfrp.com/launcher/manual.html" target="_blank" rel="noreferrer">启动器手册<ExternalLink size={13}/></a>
      </div>
    </div>
  </section>
}
