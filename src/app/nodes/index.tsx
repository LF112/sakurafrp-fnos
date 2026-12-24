import { useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress"
import { ArrowDownWideNarrow, Server } from "lucide-react"
import type { Network } from "../api"
import { PageHeader } from "../page-header"
import { SearchBox } from "../search-box"
import { EmptyState } from "../empty-state"
import { allNodes, describeFilter, listNodes } from "./catalog"
import { NodeFilter } from "./node-filter"

interface Props {
  network?: Network // 节点目录与状态
  failed: boolean // 账户同步失败
  onSettings: () => void // 打开连接设置
  refresh: ReactNode // 刷新入口
  configured: boolean // 是否已配置账号
}

export function Nodes({ network, configured, failed, refresh, onSettings }: Props) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState(allNodes)
  const keyword = query.trim().toLowerCase()
  const active = describeFilter(filter)
  const nodes = network ? listNodes(network, filter).filter(node =>
    ["#" + node.id, node.name, node.host, node.description, node.features, node.tier, node.region, node.area, node.band]
      .join(" ").toLowerCase().includes(keyword)) : []
  const total = Object.keys(network?.nodes ?? {}).length
  const hasBandwidth = nodes.some(node => node.band)

  // 同时清空关键字和组合筛选
  function handleReset() {
    setQuery("")
    setFilter(allNodes)
  }

  return <>
    <PageHeader title="节点" refresh={refresh} search={configured && <SearchBox label="搜索节点" placeholder="搜索名称、编号、域名或线路" value={query} onChange={setQuery}/>}>
      {configured && <NodeFilter filter={filter} onChange={setFilter}/>}
    </PageHeader>
    {network && <div className="summary">
      {nodes.length === total ? total : nodes.length + " / " + total} 个节点
      <span>{nodes.filter(node => node.status === "可用").length} 个可用</span>
      {network.stats.time > 0 && <span>更新于 {new Date(network.stats.time * 1000).toLocaleTimeString("zh-CN", { hour12: false })}</span>}
      {filter.byLoad && <span>低负载优先</span>}
      {active.length > 0 && <span>{active.join("、")}</span>}
      {(keyword || active.length > 0 || filter.byLoad) && <Button className="link" onClick={handleReset}>清除筛选</Button>}
    </div>}
    {nodes.length ? <div className="table-wrap"><table aria-label="节点目录">
      <thead><tr><th>节点</th><th>线路与能力</th>{hasBandwidth && <th>带宽</th>}
        <th aria-sort={filter.byLoad ? "ascending" : "none"}>
          <Button className="sort-load" aria-pressed={filter.byLoad} onClick={() => setFilter({ ...filter, byLoad: !filter.byLoad })}>负载<ArrowDownWideNarrow size={14}/></Button>
        </th>
        <th>状态</th></tr></thead>
      <tbody>{nodes.map(node => <tr key={node.id}>
        <td><div className="resource-id"><span className="resource-icon"><Server size={18}/></span><div>
          <strong>{node.name}</strong><small>#{node.id}　{node.host}</small>
        </div></div></td>
        <td data-label="能力"><div>{node.tier}{node.features && " · " + node.features}
          {node.description && <small>{node.description}</small>}
        </div></td>
        {hasBandwidth && <td data-label="带宽">{node.band || "—"}</td>}
        <td data-label="负载">{node.load !== undefined ? <div className="load">
          <Progress value={Math.min(node.load, 100)} aria-label={node.name + " 负载"}>
            <ProgressTrack><ProgressIndicator/></ProgressTrack>
          </Progress>
          {node.load.toFixed(1)}%
        </div> : "—"}</td>
        <td><span className={node.status === "可用" ? "online" : node.status === "离线" ? "muted" : "warn"}><i className="dot"/>{node.status}</span></td>
      </tr>)}</tbody>
    </table></div> : <EmptyState icon={Server} title={!configured ? "尚未连接 SakuraFrp 账户" : network ? total ? "没有匹配的节点" : "暂无节点" : failed ? "节点加载失败" : "正在读取节点"}>
      {!configured && <Button className="primary" onClick={onSettings}>配置访问密钥</Button>}
    </EmptyState>}
  </>
}
