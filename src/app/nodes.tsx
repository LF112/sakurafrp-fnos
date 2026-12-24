import { useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { Server } from "lucide-react"
import { PageHeader } from "./page-header"
import { SearchBox } from "./search-box"
import { EmptyState } from "./empty-state"
import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress"
import type { Network } from "./api"

interface Props {
  network?: Network // 节点目录与状态
  failed: boolean // 账户同步失败
  onSettings: () => void // 打开连接设置
  refresh: ReactNode // 刷新入口
  configured: boolean // 是否已配置账号
}

export function Nodes({ network, configured, failed, refresh, onSettings }: Props) {
  const [query, setQuery] = useState("")
  const nodes = Object.entries(network?.nodes ?? {}).filter(([id, node]) =>
    [id, node.name, node.host].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
  const stats = new Map(network?.stats.nodes?.map(item => [String(item.id), item]))
  return (
    <>
      <PageHeader title="节点" refresh={refresh} search={configured && <SearchBox label="搜索节点" placeholder="搜索名称、编号或域名" value={query} onChange={setQuery}/>}/>
      {network && <p className="summary">{nodes.length} 个节点{network.stats.time > 0 && <span>更新于 {new Date(network.stats.time * 1000).toLocaleTimeString("zh-CN", { hour12: false })}</span>}</p>}
      {nodes.length ? <div className="table-wrap"><table aria-label="节点目录">
        <thead><tr><th>节点</th><th>带宽</th><th>负载</th><th>状态</th></tr></thead>
        <tbody>{nodes.map(([id, node]) => {
          const metric = stats.get(id)
          const offline = metric ? metric.online < 0 : Boolean(node.flag & 512)
          return <tr key={id}>
            <td><div className="resource-id"><span className="resource-icon"><Server size={18}/></span><div>
              <strong>{node.name}</strong><small>#{id}　{node.host}</small>
            </div></div></td>
            <td data-label="带宽">{node.band || "—"}</td>
            <td data-label="负载">{!offline && metric ? <div className="load">
              <Progress value={Math.min(metric.load, 100)} aria-label={node.name + " 负载"}>
                <ProgressTrack><ProgressIndicator/></ProgressTrack>
              </Progress>
              {metric.load.toFixed(1)}%
            </div> : "—"}</td>
            <td><span className={offline ? "muted" : node.flag & 4 ? "online" : "warn"}><i className="dot"/>{offline ? "离线" : node.flag & 4 ? "在线" : "满载"}</span></td>
          </tr>
        })}</tbody>
      </table></div> : <EmptyState icon={Server} title={!configured ? "尚未连接 SakuraFrp 账户" : network ? query ? "没有匹配的节点" : "暂无节点" : failed ? "节点加载失败" : "正在读取节点"}>
        {!configured ? <Button className="primary" onClick={onSettings}>配置访问密钥</Button> : query && <Button className="link" onClick={() => setQuery("")}>清空搜索</Button>}
      </EmptyState>}
    </>
  )
}
