import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxItemIndicator,
  ComboboxLabel, ComboboxList, ComboboxTrigger,
} from "@ui-sdk/react/combobox"
import type { Network } from "../api"
import { ScrollRegion } from "../scroll-region"

interface Props {
  network: Network // 节点及实时状态
  protocol: string // 隧道协议
  current?: number // 迁移时排除当前节点
}

export function NodePicker({ network, protocol, current }: Props) {
  const offline = new Set(network.stats.nodes?.filter(item => item.online < 0).map(item => item.id))
  const nodes = Object.entries(network.nodes).filter(([id, { flag }]) => {
    // v4 标记的第 9 位表示离线，第 2 位表示接受新隧道
    if (Number(id) === current || offline.has(Number(id)) || flag & 512 || !(flag & 4)) {
      return false
    }
    if (protocol === "http" || protocol === "https") {
      return Boolean(flag & 3)
    }
    return protocol !== "udp" || Boolean(flag & 32)
  })

  return <div className="node-picker">
    <Combobox name="node" required autoHighlight>
      <ComboboxLabel>{current === undefined ? "穿透节点" : "目标节点"}</ComboboxLabel>
      <div data-slot="row">
        <ComboboxInput placeholder="搜索节点名称、编号或域名" />
        <ComboboxTrigger aria-label="展开节点列表" />
      </div>
      <ComboboxContent>
        <ScrollRegion className="popup-scroll">
          <ComboboxEmpty>{nodes.length ? "没有匹配的节点" : "当前协议暂无可用节点"}</ComboboxEmpty>
          <ComboboxList>
            {nodes.map(([id, target]) => {
              const label = "#" + id + "　" + target.name
              return <ComboboxItem key={id} value={id} label={label} keywords={[target.host]}>
                {label}<ComboboxItemIndicator />
              </ComboboxItem>
            })}
          </ComboboxList>
        </ScrollRegion>
      </ComboboxContent>
    </Combobox>
  </div>
}
