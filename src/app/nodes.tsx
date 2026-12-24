import { useState } from "react"
import { Input } from "@ui-sdk/react/input"
import { Progress, ProgressIndicator, ProgressTrack } from "@ui-sdk/react/progress"
import type { Network } from "./api"

interface Props {
  network?: Network // 节点目录与状态
  configured: boolean // 是否已配置账号
}

export function Nodes({ network, configured }: Props) {
  const [query, setQuery] = useState("")
  const nodes = Object.entries(network?.nodes ?? {}).filter(([id, node]) =>
    [id, node.name, node.host].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
  const stats = new Map(network?.stats.nodes?.map(item => [String(item.id), item]))
  return (
    <>
      <div className="toolbar">
        <Input type="search" aria-label="搜索节点" className="search" placeholder="搜索节点名称、编号或域名" value={query} onValueChange={setQuery}/>
        <span>{nodes.length} 个节点{network?.stats.time ? "　·　" + new Date(network.stats.time * 1000).toLocaleTimeString() : ""}</span>
      </div>
      {nodes.length ? <div className="table-wrap"><table>
        <thead><tr><th>节点</th><th>带宽</th><th>负载</th><th>状态</th></tr></thead>
        <tbody>{nodes.map(([id, node]) => {
          const metric = stats.get(id)
          const offline = metric ? metric.online < 0 : Boolean(node.flag & 512)
          return <tr key={id}>
            <td><strong>{node.name}</strong><small>#{id}　{node.host}</small></td>
            <td>{node.band || "—"}</td>
            <td>{!offline && metric ? <div className="load">
              <Progress value={Math.min(metric.load, 100)} aria-label={node.name + " 负载"}>
                <ProgressTrack><ProgressIndicator/></ProgressTrack>
              </Progress>
              {metric.load.toFixed(1)}%
            </div> : "—"}</td>
            <td><span className={offline ? "muted" : node.flag & 4 ? "online" : "warn"}><i className="dot"/>{offline ? "离线" : node.flag & 4 ? "在线" : "满载"}</span></td>
          </tr>
        })}</tbody>
      </table></div> : <p className="empty">{!configured ? "请先配置访问密钥" : network ? "没有匹配的节点" : "正在读取节点…"}</p>}
    </>
  )
}
