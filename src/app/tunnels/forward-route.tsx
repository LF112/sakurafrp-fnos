import { useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { ArrowRight, Check, Copy } from "lucide-react"
import type { Tunnel } from "../api"
import { connection, copyAddress } from "./connection"

interface Props {
  tunnel: Pick<Tunnel, "type" | "remote" | "local_ip" | "local_port" | "name"> // 公网入口和本地转发目标
  host?: string // TCP 和 UDP 隧道的节点域名
}

export function ForwardRoute({ tunnel, host }: Props) {
  const [feedback, setFeedback] = useState("")
  const address = connection(tunnel, host)
  const portOnly = !address && /^\d+$/.test(tunnel.remote)
  const ip = tunnel.local_ip.includes(":") && !tunnel.local_ip.startsWith("[") ? "[" + tunnel.local_ip + "]" : tunnel.local_ip

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(""), 2400)
    return () => window.clearTimeout(timer)
  }, [feedback])

  // 复制失败时保留可选中的完整文本
  async function handleCopy() {
    setFeedback(await copyAddress(address) ? "已复制" : "请手动复制")
  }

  return <div className="forward-route">
    <div>
      <div className="address-label">
        <small role="status">{feedback || (portOnly ? "公网端口" : "公网入口")}</small>
        {address && <Button className="copy-address" aria-label={tunnel.name + " 复制连接方式"} title="复制连接方式" onClick={handleCopy}>
          {feedback === "已复制" ? <Check size={13}/> : <Copy size={13}/>}
        </Button>}
      </div>
      <span className="public-address">{address || tunnel.remote || "—"}</span>
    </div>
    {tunnel.type !== "wol" && <>
      <ArrowRight size={15} aria-label="转发至"/>
      <div><small>本地服务</small><span>{ip}:{tunnel.local_port}</span></div>
    </>}
  </div>
}
