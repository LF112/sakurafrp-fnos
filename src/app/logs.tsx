import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Input } from "@ui-sdk/react/input"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Pause, Play } from "lucide-react"

interface Props {
  logs: string[] // 已在服务端过滤的启动器日志
}

export function Logs({ logs }: Props) {
  const [query, setQuery] = useState("")
  const [wrap, setWrap] = useState(true)
  // 暂停时固定当前快照，仍可在其中搜索
  const [snapshot, setSnapshot] = useState<string[]>()
  const lines = snapshot ?? logs
  const keyword = query.trim().toLowerCase()
  const visible = lines.filter(line => line.toLowerCase().includes(keyword)).reverse()

  return <>
    <div className="toolbar">
      <Input className="search" type="search" aria-label="搜索日志" placeholder="搜索隧道名称、编号或关键字" value={query} onValueChange={setQuery}/>
      <div className="actions">
        <label className="flex items-center gap-2 mr-2">自动换行
          <Switch checked={wrap} onCheckedChange={setWrap}><SwitchThumb/></Switch>
        </label>
        <Button onClick={() => setSnapshot(snapshot ? undefined : logs)}>
          {snapshot ? <><Play size={14}/>继续更新</> : <><Pause size={14}/>暂停更新</>}
        </Button>
      </div>
    </div>
    <p className="muted mb-3">启动器日志　{visible.length} / {lines.length} 行{snapshot && "　·　已暂停"}</p>
    <pre className="logs" data-wrap={wrap} data-agent-hidden>
      {visible.join("\n") || (keyword ? "没有匹配的日志" : "暂无日志")}
    </pre>
  </>
}
