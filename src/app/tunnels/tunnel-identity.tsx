import { Toggle, ToggleIcon } from "@ui-sdk/react/toggle"
import { Cable, Globe, Radio, Route, Star, Zap, type LucideIcon } from "lucide-react"
import type { Tunnel } from "../api"
import { usePreferences } from "../preferences"

interface Props {
  tunnel: Pick<Tunnel, "name" | "id" | "type" | "note"> // 本机或账户隧道
  canStar?: boolean // 在隧道列表中标记常用项
}

// 协议沿用相同图形区分 Web、数据报、端口导出和唤醒
const icons: Record<string, LucideIcon> = { tcp: Cable, udp: Radio, etcp: Route, eudp: Route, http: Globe, https: Globe, wol: Zap }

export function TunnelIdentity({ tunnel, canStar }: Props) {
  const Icon = icons[tunnel.type] ?? Cable
  const { stars, noteFirst, change } = usePreferences()
  const starred = stars.includes(tunnel.id)
  const showNote = noteFirst && tunnel.note

  /**
   * 按隧道编号在两个视图间同步星标
   * @param pressed 是否保留星标
   */
  function handleStar(pressed: boolean) {
    change({ stars: pressed ? [...stars, tunnel.id] : stars.filter(id => id !== tunnel.id) })
  }

  return <div className="resource-id">
    <span className="resource-icon" data-protocol={tunnel.type}><Icon size={20} aria-hidden="true"/></span>
    <div>
      <div className="tunnel-name">
        <strong>{showNote ? tunnel.note : tunnel.name}</strong>
        {canStar && <Toggle className="star" aria-label={tunnel.name + " 星标"} title={starred ? "取消星标" : "添加星标"}
          pressed={starred} onPressedChange={handleStar}><ToggleIcon><Star size={15}/></ToggleIcon></Toggle>}
      </div>
      <small>{tunnel.type.toUpperCase()}<span className="meta-separator">·</span>#{tunnel.id}{tunnel.note && <>　{showNote ? tunnel.name : tunnel.note}</>}</small>
    </div>
  </div>
}
