import { useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { PageHeader } from "./page-header"
import { SearchBox } from "./search-box"
import { EmptyState } from "./empty-state"
import { ScrollRegion } from "./scroll-region"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Pause, Play, ScrollText } from "lucide-react"

interface Props {
  refresh: ReactNode // 刷新入口
  logs: string[] // 已在服务端过滤的启动器日志
}

export function Logs({ logs, refresh }: Props) {
  const [query, setQuery] = useState("")
  const [wrap, setWrap] = useState(true)
  // 暂停时固定当前快照，仍可在其中搜索
  const [snapshot, setSnapshot] = useState<string[]>()
  const lines = snapshot ?? logs
  const keyword = query.trim().toLowerCase()
  const visible = lines.filter(line => line.toLowerCase().includes(keyword)).reverse()

  return <>
    <PageHeader title="日志" refresh={refresh} search={<SearchBox label="搜索日志" placeholder="搜索隧道、编号或关键字" value={query} onChange={setQuery}/>}>
      <Button onClick={() => setSnapshot(snapshot ? undefined : logs)}>
        {snapshot ? <><Play size={14}/>继续更新</> : <><Pause size={14}/>暂停更新</>}
      </Button>
    </PageHeader>
    <section className="log-panel" aria-label="启动器日志">
      <div className="log-head">
        <div><ScrollText size={16}/><h2>启动器日志</h2><span className={snapshot ? "warn" : "online"}><i className="dot"/>{snapshot ? "已暂停" : "实时"}</span></div>
        <label className="switch-label compact-switch">自动换行<Switch checked={wrap} onCheckedChange={setWrap}><SwitchThumb/></Switch></label>
      </div>
      <ScrollRegion className="log-scroll" label="日志内容" horizontal={!wrap}>
        {visible.length ? <ol className="logs" data-wrap={wrap} data-agent-hidden>
          {visible.map((line, index) => <li key={index}>{line}</li>)}
        </ol> : <EmptyState icon={ScrollText} title={keyword ? "没有匹配的日志" : "暂无启动器日志"}/>}
      </ScrollRegion>
      <div className="log-foot">{visible.length} / {lines.length} 行<span>最新在前</span></div>
    </section>
  </>
}
