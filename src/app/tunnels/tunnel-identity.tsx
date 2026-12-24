import { Cable, Globe, Radio, Route, Zap, type LucideIcon } from "lucide-react"
import type { Tunnel } from "../api"

interface Props {
  tunnel: Pick<Tunnel, "name" | "id" | "type" | "note"> // 本机或账户隧道
}

// 协议沿用相同图形区分 Web、数据报、端口导出和唤醒
const icons: Record<string, LucideIcon> = { tcp: Cable, udp: Radio, etcp: Route, eudp: Route, http: Globe, https: Globe, wol: Zap }

export function TunnelIdentity({ tunnel }: Props) {
  const Icon = icons[tunnel.type] ?? Cable
  return <div className="resource-id">
    <span className="resource-icon" data-protocol={tunnel.type}><Icon size={20} aria-hidden="true"/></span>
    <div>
      <strong>{tunnel.name}</strong>
      <small>{tunnel.type.toUpperCase()}<span className="meta-separator">·</span>#{tunnel.id}{tunnel.note && <>　{tunnel.note}</>}</small>
    </div>
  </div>
}
