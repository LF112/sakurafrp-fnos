import { ArrowRight } from "lucide-react"
import type { Tunnel } from "../api"

interface Props {
  tunnel: Pick<Tunnel, "type" | "remote" | "local_ip" | "local_port"> // 公网入口和本地转发目标
}

export function ForwardRoute({ tunnel }: Props) {
  return <div className="forward-route">
    <div><small>{/^\d+$/.test(tunnel.remote) ? "公网端口" : "公网入口"}</small><span>{tunnel.remote || "—"}</span></div>
    {tunnel.type !== "wol" && <>
      <ArrowRight size={15} aria-label="转发至"/>
      <div><small>本地服务</small><span>{tunnel.local_ip}:{tunnel.local_port}</span></div>
    </>}
  </div>
}
