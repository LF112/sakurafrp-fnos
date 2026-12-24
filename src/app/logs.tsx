import { useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { Menu, MenuContent, MenuItemIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@ui-sdk/react/menu"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { ArrowDown, ArrowUp, Download, Eraser, ListFilter, Pause, Play, ScrollText, Undo2 } from "lucide-react"
import { PageHeader } from "./page-header"
import { SearchBox } from "./search-box"
import { EmptyState } from "./empty-state"
import { ScrollRegion } from "./scroll-region"
import { download } from "./download"
import { usePreferences } from "./preferences"

interface Props {
  refresh: ReactNode // 刷新入口
  logs: string[] // 已在服务端过滤的启动器日志
  initialQuery: string // 从本机控制进入时按隧道名称筛选
}

// 启动器用完整级别，frpc 用单个字母
const levels: Record<string, string> = { "": "全部级别", E: "错误", W: "警告", I: "信息", D: "调试", T: "跟踪" }

export function Logs({ logs, initialQuery, refresh }: Props) {
  const [query, setQuery] = useState(initialQuery)
  const [level, setLevel] = useState("")
  const { wrap, newestFirst, change } = usePreferences()
  const [snapshot, setSnapshot] = useState<string[]>()
  const [cleared, setCleared] = useState<string[]>()
  const source = snapshot ?? logs
  // 服务每次只返回最近 120 行，清屏后仅隐藏两个快照的重叠部分
  const start = cleared?.findIndex((line, i) => line === source[0] && cleared.slice(i).every((text, j) => text === source[j])) ?? -1
  const lines = cleared && start >= 0 ? source.slice(cleared.length - start) : source
  const keyword = query.trim().toLowerCase()
  const visible = lines.filter(line => line.toLowerCase().includes(keyword)).map(line => {
    const launcher = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\s+(error|fatal|warn(?:ing)?|info|debug|trace)\b/i.exec(line)
    const code = launcher?.[1][0].toUpperCase() ?? /^\w+\[[^\]]+\]\s+\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d \[([IEWTDF])\]/.exec(line)?.[1]
    return { line, code: code === "F" ? "E" : code }
  }).filter(item => !level || item.code === level)

  // 导出当前筛选结果，保持日志文件的时间顺序
  function handleDownload() {
    download(new Blob([visible.map(item => item.line).join("\n") + "\n"], { type: "text/plain;charset=utf-8" }), "log")
  }

  // 清屏只影响当前视图，继续接收新日志
  function handleClear() {
    setCleared(logs)
    setSnapshot(undefined)
  }

  return <>
    <PageHeader title="日志" refresh={refresh} search={<SearchBox label="搜索日志" placeholder="搜索隧道名称或关键字" value={query} onChange={setQuery}/>}>
      <Button onClick={() => setSnapshot(snapshot ? undefined : logs)}>
        {snapshot ? <><Play size={14}/>继续更新</> : <><Pause size={14}/>暂停更新</>}
      </Button>
      <Button onClick={handleDownload} disabled={!visible.length} title="按时间顺序下载筛选结果"><Download size={14}/>下载</Button>
    </PageHeader>
    <section className="log-panel" aria-label="启动器日志">
      <div className="log-head">
        <div><ScrollText size={16}/><h2>启动器日志</h2><span className={snapshot ? "warn" : "online"}><i className="dot"/>{snapshot ? "已暂停" : "实时"}</span></div>
        <div className="actions">
          <Menu>
            <MenuTrigger className={level ? "filtered" : ""} aria-label={"日志级别 · " + levels[level]}><ListFilter size={15}/>{levels[level]}</MenuTrigger>
            <MenuContent>
              <ScrollRegion className="popup-scroll">
                <MenuRadioGroup value={level} onValueChange={setLevel} aria-label="日志级别">
                  {Object.entries(levels).map(([code, name]) => <MenuRadioItem key={code} value={code}><MenuItemIndicator/>{name}</MenuRadioItem>)}
                </MenuRadioGroup>
              </ScrollRegion>
            </MenuContent>
          </Menu>
          <label className="switch-label compact-switch">自动换行<Switch checked={wrap} onCheckedChange={value => change({ wrap: value })}><SwitchThumb/></Switch></label>
          <Button className="link" onClick={handleClear} disabled={!lines.length} title="仅清空当前视图"><Eraser size={14}/>清屏</Button>
        </div>
      </div>
      <ScrollRegion className="log-scroll" label="日志内容" horizontal={!wrap}>
        {visible.length ? <ol className="logs" data-wrap={wrap} data-agent-hidden>
          {(newestFirst ? [...visible].reverse() : visible).map(({ line, code }, index) => <li key={index} data-level={code}>{line}</li>)}
        </ol> : <EmptyState icon={ScrollText} title={cleared && !lines.length ? "已清屏，等待新日志" : keyword || level ? "没有匹配的日志" : "暂无启动器日志"}/>}
      </ScrollRegion>
      <div className="log-foot">
        <span>{visible.length} / {lines.length} 行</span>
        {cleared && <Button className="link" onClick={() => setCleared(undefined)}><Undo2 size={14}/>恢复显示</Button>}
        <Button className="link" onClick={() => change({ newestFirst: !newestFirst })}>
          {newestFirst ? <><ArrowDown size={14}/>最新在前</> : <><ArrowUp size={14}/>最早在前</>}
        </Button>
      </div>
    </section>
  </>
}
