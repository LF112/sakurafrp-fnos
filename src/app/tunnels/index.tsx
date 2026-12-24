import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Activity, ArrowRight, Play, RotateCw, Square } from "lucide-react"
import { duration, type Network, type Run, type State, type Tunnel } from "../api"
import { ask } from "../confirm-dialog"
import { CreateTunnel } from "./create-tunnel"
import { TunnelActions } from "./tunnel-actions"

interface Props {
  state: State // 本地启动器状态
  network?: Network // 账户隧道和节点
  busy: boolean // 是否正在处理操作
  onRun: Run // 管理操作
  onSettings: () => void // 打开设置
}

export function Tunnels({ state, network, busy, onRun, onSettings }: Props) {
  const [error, setError] = useState("")
  const selected = state.settings.auto_start_tunnels ?? []

  /**
   * 通过隧道远程访问时，停止或重启会断开当前连接
   * @param action 操作名称
   * @param id 修改自启时的隧道编号
   * @param enabled 是否加入自启
   */
  async function handleChange(action: string, id?: number, enabled?: boolean) {
    const stop = action === "停止"
    if (state.pid && !await ask({
      title: id ? (enabled ? "开启" : "关闭") + "隧道 #" + id + " 的本机自启？" : action + "启动器？",
      description: stop ? "所有本机隧道将停止，远程访问可能中断" : "启动器将重启，所有本机隧道会短暂断开",
      action: id ? "更新并重启" : "确认" + action,
      danger: stop,
    })) return
    setError("")
    try {
      if (id) {
        await onRun("tunnel", { id, enabled }, "已更新本机自启")
      } else {
        await onRun("service", { action: state.pid ? stop ? "stop" : "restart" : "start" }, "已" + action + "启动器")
      }
    } catch (reason) {
      setError(String(reason))
    }
  }

  /**
   * 删除影响所有设备，仅本机自启的隧道需要更新启动器配置
   * @param tunnel 待删除的云端隧道
   */
  async function handleDelete(tunnel: Tunnel) {
    const local = selected.includes(tunnel.id)
    if (!await ask({
      title: "删除隧道「" + tunnel.name + "」#" + tunnel.id + "？",
      description: "将从账户永久删除此隧道，所有设备的公网入口将失效" +
        (local ? "，并移出本机自启" : "") +
        (local && state.pid ? "，启动器重启时其他本机隧道会短暂断开" : ""),
      action: "永久删除",
      danger: true,
    })) return
    setError("")
    try {
      await onRun("tunnel/delete", { id: tunnel.id }, "已删除隧道 #" + tunnel.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除失败")
    }
  }

  return (
    <>
      <section className="service">
        <div className="flex items-center gap-3">
          <div className="activity"><Activity size={23} /></div>
          <div>
            <div className="flex items-center gap-3"><h2>启动器</h2><span className={state.pid ? "online" : "muted"}><i className="dot"/>{state.pid ? "运行中" : "已停止"}</span></div>
            <p>{state.pid ? "PID " + state.pid + "　·　" + duration(state.since) : state.configured ? "已保存配置" : "尚未配置访问密钥"}</p>
          </div>
        </div>
        <div className="actions">
          {!state.configured ? <Button className="primary" onClick={onSettings}>前往设置<ArrowRight size={15}/></Button> : state.pid ? <>
            <Button disabled={busy} onClick={() => handleChange("重启")}><RotateCw size={14}/>重启</Button>
            <Button disabled={busy} onClick={() => handleChange("停止")}><Square size={13}/>停止</Button>
          </> : <Button disabled={busy} className="primary" onClick={() => handleChange("启动")}><Play size={14}/>启动</Button>}
        </div>
      </section>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="toolbar">
        <div>
          <h2>账户隧道</h2>
          {network && <small>{network.tunnels.filter(t => t.online).length} / {network.tunnels.length} 在线　·　{selected.length} 条本机自启</small>}
        </div>
        {network && <div className="actions"><CreateTunnel network={network} onRun={onRun} /></div>}
      </div>
      {network?.tunnels.length ? <div className="table-wrap"><table className="tunnels">
        <thead><tr><th>名称</th><th>节点</th><th>公网 → 本地</th><th>状态</th><th>本机自启</th><th>操作</th></tr></thead>
        <tbody>{network.tunnels.map(t => <tr key={t.id}>
          <td><strong>{t.name}</strong><small>#{t.id}　{t.type.toUpperCase()}</small>
            {t.note && <small className="tunnel-note" title={t.note}>{t.note}</small>}
          </td>
          <td>{network.nodes[t.node]?.name ?? "#" + t.node}</td>
          <td>{t.remote || "—"}{t.type !== "wol" && <small>{t.local_ip}:{t.local_port}</small>}</td>
          <td><span className={t.online ? "online" : "muted"}><i className="dot" />{t.online ? "在线" : t.status ? "受限" : "离线"}</span></td>
          <td><Switch aria-label={t.name + " 本机自启"} disabled={busy} checked={selected.includes(t.id)}
            onCheckedChange={checked => handleChange("自启", t.id, checked)} data-agent-confirm={state.pid ? undefined : "更改本机自启列表"}>
            <SwitchThumb/>
          </Switch></td>
          <td><TunnelActions tunnel={t} network={network} busy={busy} onRun={onRun} onDelete={handleDelete} /></td>
        </tr>)}</tbody>
      </table></div> : <p className="empty">{!state.configured ? "配置访问密钥后即可同步隧道" : network ? "暂无隧道" : "正在同步隧道…"}</p>}
    </>
  )
}
