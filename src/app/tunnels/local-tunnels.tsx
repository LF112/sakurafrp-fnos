import { Button } from "@ui-sdk/react/button"
import { ArrowDown, ArrowRight, ArrowUp, Play, Power } from "lucide-react"
import type { LocalTunnel, State } from "../api"

interface Props {
  state: State // 本机启动器快照
  tunnels: LocalTunnel[] // 搜索后的本机隧道
  busy: boolean // 正在提交操作
  onToggle: (id: number, enabled: boolean) => Promise<void> // 仅操作选中的隧道
}

// 顺序对应启动器 Tunnel.State
const states = ["已停止", "启动中", "运行中", "停止中", "启动失败"]

export function LocalTunnels({ state, tunnels, busy, onToggle }: Props) {
  if (!state.pid) {
    return <p className="empty">请先启动启动器，或在账户隧道中设置本机自启</p>
  }
  if (!state.local) {
    return <p className="empty" role="status">正在连接本机启动器…</p>
  }
  if (!tunnels.length) {
    return <p className="empty" role="status">{Object.keys(state.local).length ? "没有匹配的隧道" : "暂无本机隧道，请同步隧道"}</p>
  }

  return <>
    <p className="tunnel-summary muted">
      <span>{tunnels.filter(t => t.state === 2).length} / {tunnels.length} 运行中</span>
      <span>启停隧道会同步更改本机自启</span>
    </p>
    <div className="local-head" aria-hidden="true">
      <span>隧道</span><span>状态</span>
      <div className="local-traffic"><span>连接数</span><span>累计上传</span><span>累计下载</span></div>
      <span>操作</span>
    </div>
    <ul aria-label="本机隧道">
      {tunnels.map(t => {
        const stats = t.enabled ? state.traffic?.[t.id] : undefined
        const action = t.enabled ? "停止" : "启动"
        return <li className="local-row" key={t.id}>
          <div className="tunnel-name">
            <strong>{t.name}</strong><span>#{t.id}</span><span>{t.type.toUpperCase()}</span>
          </div>
          {(t.remote || t.type !== "wol") && <small className="local-route">
            <span>{t.remote || "—"}</span>
            {t.type !== "wol" && <span><ArrowRight size={14}/><span className="sr-only">转发至</span>{t.local_ip}:{t.local_port}</span>}
          </small>}
          <span className={"local-state " + (t.state === 2 ? "online" : t.state === 4 ? "warn" : "muted")}>
            <i className="dot"/>{states[t.state] ?? "未知"}
          </span>
          <div className="local-traffic">
            {stats ? <>
              <span>{stats.connections} 连接</span>
              <span><ArrowUp size={14}/><span className="sr-only">上传</span>{bytes(stats.upload)}</span>
              <span><ArrowDown size={14}/><span className="sr-only">下载</span>{bytes(stats.download)}</span>
            </> : t.enabled && <span>暂无统计</span>}
          </div>
          <Button className={t.enabled ? "stop" : "run"} aria-label={action + "本机隧道 " + t.name + " #" + t.id} disabled={busy || t.state === 3}
            onClick={() => onToggle(t.id, !t.enabled)} data-agent-confirm={t.enabled ? undefined : "启动本机隧道并开启自启"}>
            {t.enabled ? <Power size={16}/> : <Play size={16} fill="currentColor"/>}{action}
          </Button>
        </li>
      })}
    </ul>
  </>
}

/**
 * 按二进制单位展示本机累计流量
 * @param value 启动器统计的字节数
 */
function bytes(value: number) {
  const units = ["B", "KiB", "MiB", "GiB", "TiB"]
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }
  return value.toFixed(index ? 1 : 0) + " " + units[index]
}
