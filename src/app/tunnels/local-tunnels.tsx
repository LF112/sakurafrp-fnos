import { useRef, type MouseEvent } from "react"
import { Button } from "@ui-sdk/react/button"
import { ArrowDown, Route, ArrowUp, Play, Power, RotateCw, ScrollText } from "lucide-react"
import { bytes, type LocalTunnel, type Network, type State } from "../api"
import { EmptyState } from "../empty-state"
import { usePreferences } from "../preferences"
import { ForwardRoute } from "./forward-route"
import { TunnelIdentity } from "./tunnel-identity"

interface Props {
  state: State // 本机启动器快照
  tunnels: LocalTunnel[] // 搜索后的本机隧道
  nodes: Map<number, Network["nodes"][number]> // 按隧道编号查找节点
  busy: boolean // 正在提交操作
  onOverview: () => void // 前往概览启动服务
  onLogs: (name: string) => void // 查看隧道日志
  onToggle: (id: number, enabled: boolean) => Promise<void> // 仅操作选中的隧道
  onRestart: (tunnel: LocalTunnel) => Promise<void> // 重启本机隧道
}

// 顺序对应启动器 Tunnel.State
const states = ["已停止", "启动中", "运行中", "停止中", "启动失败"]

export function LocalTunnels({ state, tunnels, nodes, busy, onToggle, onRestart, onOverview, onLogs }: Props) {
  const { doubleStart } = usePreferences()
  const lastStart = useRef<{ id: number, time: number } | null>(null)

  /**
   * 双击模式同时支持触摸连按，键盘激活仍只需一次
   * @param event 启停按钮的点击事件
   * @param tunnel 目标隧道
   */
  function handleToggle(event: MouseEvent, tunnel: LocalTunnel) {
    if (doubleStart && !tunnel.enabled && event.detail > 0) {
      const last = lastStart.current
      lastStart.current = { id: tunnel.id, time: event.timeStamp }
      if (last?.id !== tunnel.id || event.timeStamp - last.time > 700) return
    }
    lastStart.current = null
    void onToggle(tunnel.id, !tunnel.enabled)
  }

  if (!state.pid) {
    return <EmptyState icon={Route} title="启动器已停止"><Button className="link" onClick={onOverview}>前往概览启动</Button></EmptyState>
  }
  if (!state.local || !tunnels.length) {
    return <EmptyState icon={Route} title={!state.local ? "正在连接本机启动器" : Object.keys(state.local).length ? "没有匹配的隧道" : "暂无本机隧道"}/>
  }
  return <>
    <p className="summary">{tunnels.filter(t => t.state === 2).length} / {tunnels.length} 运行中<span>启停时同步更改本机自启</span></p>
    <ul className="resources" aria-label="本机隧道">
      {tunnels.map(t => {
        const stats = t.enabled ? state.traffic?.[t.id] : undefined
        const action = t.enabled ? "停止" : doubleStart ? "双击启动" : "启动"
        return <li className="resource" key={t.id}>
          <div className="resource-head">
            <TunnelIdentity tunnel={t} canStar/>
            <span className={t.state === 2 ? "online" : t.state === 4 ? "failed" : "muted"}><i className="dot"/>{states[t.state] ?? "未知"}</span>
            <div className="actions">
              <Button className="icon-button" aria-label={"查看 " + t.name + " 日志"} title="查看隧道日志" onClick={() => onLogs(t.name)}><ScrollText size={15}/></Button>
              {t.enabled && (t.state === 2 || t.state === 4) && <Button aria-label={"重启本机隧道 " + t.name + " #" + t.id}
                disabled={busy} pendingAnnouncement="正在重启隧道" onClick={() => onRestart(t)}>
                <RotateCw size={14}/>重启
              </Button>}
              <Button className={t.enabled ? "stop" : "run"} aria-label={action + "本机隧道 " + t.name + " #" + t.id}
                disabled={busy || t.state === 3} onClick={event => handleToggle(event, t)} data-agent-confirm={t.enabled ? undefined : "启动本机隧道并开启自启"}>
                {t.enabled ? <Power size={14}/> : <Play size={14}/>}{action}
              </Button>
            </div>
          </div>
          <div className="resource-body">
            <ForwardRoute tunnel={t} host={nodes.get(t.id)?.host}/>
            {stats ? <div className="traffic">
              <span>{stats.connections} 连接</span>
              <span><ArrowUp size={14}/><span className="sr-only">累计上传</span>{bytes(stats.upload)}</span>
              <span><ArrowDown size={14}/><span className="sr-only">累计下载</span>{bytes(stats.download)}</span>
            </div> : t.enabled && <small>暂无统计</small>}
          </div>
        </li>
      })}
    </ul>
  </>
}
