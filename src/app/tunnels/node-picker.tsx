import { useState } from "react"
import {
  Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxItemIndicator,
  ComboboxLabel, ComboboxList, ComboboxTrigger,
} from "@ui-sdk/react/combobox"
import type { Network } from "../api"
import { allNodes, describeFilter, listNodes } from "../nodes/catalog"
import { NodeFilter } from "../nodes/node-filter"
import { ScrollRegion } from "../scroll-region"

interface Props {
  network: Network // 节点及实时状态
  protocol: string // 隧道协议
  current?: number // 迁移时排除当前节点
}

export function NodePicker({ network, protocol, current }: Props) {
  const [filter, setFilter] = useState({ ...allNodes, byLoad: true })
  const [selected, setSelected] = useState<string | null>(null)
  const nodes = listNodes(network, filter, protocol).filter(node => Number(node.id) !== current)
  const target = nodes.find(node => node.id === selected)
  const active = describeFilter(filter)

  return <div className="node-picker">
    <Combobox name="node" required autoHighlight value={target?.id ?? null} onValueChange={setSelected}>
      <div className="node-picker-head">
        <ComboboxLabel>{current === undefined ? "穿透节点" : "目标节点"}<span> · {nodes.length} 个可用</span></ComboboxLabel>
        <NodeFilter filter={filter} onChange={setFilter} picker/>
      </div>
      <div data-slot="row">
        <ComboboxInput placeholder="搜索名称、编号、域名或线路"/>
        <ComboboxTrigger aria-label="展开节点列表"/>
      </div>
      <ComboboxContent>
        <ScrollRegion className="popup-scroll">
          <ComboboxEmpty>{nodes.length ? "没有匹配的节点" : "没有符合条件的可用节点"}</ComboboxEmpty>
          <ComboboxList>
            {nodes.map(node => {
              const label = "#" + node.id + "　" + node.name
              return <ComboboxItem key={node.id} value={node.id} label={label} keywords={[node.host, node.description, node.tier, node.features, node.region, node.area ?? ""]}>
                <div className="node-option">{label}<small>{node.tier}{node.features && " · " + node.features}</small></div>
                {node.load !== undefined && <small>{node.load.toFixed(1)}%</small>}
                <ComboboxItemIndicator/>
              </ComboboxItem>
            })}
          </ComboboxList>
        </ScrollRegion>
      </ComboboxContent>
    </Combobox>
    {active.length > 0 && <small>{active.join("、")}</small>}
    {target && (target.description || target.flag & 256) ? <small>{target.flag & 256 ? "此节点要求启用访问认证　" : ""}{target.description}</small> : null}
  </div>
}
