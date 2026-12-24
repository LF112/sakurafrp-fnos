import { useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { Activity, Cable, CircleAlert, CircleCheck, LayoutDashboard, RefreshCw, ScrollText, Server, Settings2, ShieldCheck, X } from "lucide-react"
import { useManager } from "./api"
import { Overview } from "./overview"
import { PageHeader } from "./page-header"
import { EmptyState } from "./empty-state"
import { Tunnels } from "./tunnels"
import { Nodes } from "./nodes"
import { Certificates } from "./certificates"
import { Logs } from "./logs"
import { Settings } from "./settings"
import { ConfirmDialog } from "./confirm-dialog"
import { ScrollRegion } from "./scroll-region"
import { PreferencesContext, useBrowserPreferences } from "./preferences"

// 飞牛窗口缩小时切换为顶部标签
const compact = window.matchMedia("(max-width: 720px)")
// 依照日常巡检、资源管理和维护排列入口
const pages = [
  ["概览", LayoutDashboard],
  ["隧道", Cable],
  ["节点", Server],
  ["证书", ShieldCheck],
  ["日志", ScrollText],
  ["设置", Settings2],
] as const

interface Report {
  text: string // 需要手动关闭的操作结果
  warning: boolean // 部分成功或仍需处理
}

export function App() {
  const preferences = useBrowserPreferences()
  const [small, setSmall] = useState(compact.matches)
  const [page, setPage] = useState("概览")
  const [view, setView] = useState("local")
  const [logQuery, setLogQuery] = useState("")
  const { state, network, networkFailed, error, loading, busy, handleRefresh, run } = useManager(["概览", "隧道", "日志"].includes(page))
  const [dismissed, setDismissed] = useState<Error>()
  const [notice, setNotice] = useState("")
  const [report, setReport] = useState<Report>()
  const problem = error !== dismissed ? error?.message : undefined

  useEffect(() => {
    const handleSize = () => setSmall(compact.matches)
    compact.addEventListener("change", handleSize)
    return () => compact.removeEventListener("change", handleSize)
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(""), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  /**
   * 操作失败交由当前表单处理，保留用户输入
   * @param path 操作名称
   * @param data 提交参数
   * @param message 完成提示
   */
  async function handleRun(path: string, data: object, message: string) {
    const result = await run(path, data)
    if (result !== true && "created" in result) {
      const lines = ["已创建 " + result.created.length + " 条隧道"]
      for (const t of result.created) {
        lines.push(t.name + "　#" + t.id + "　" + (t.remote || "未返回公网端口"))
      }
      if (result.warning) {
        lines.push(result.warning)
      }
      setReport({ text: lines.join("\n"), warning: Boolean(result.warning) })
      setNotice("")
    } else if (result !== true && "id" in result) {
      setNotice(message + " #" + result.id + (result.remote ? "　·　" + result.remote : ""))
    } else if (result !== true && result.warning) {
      setReport({ text: message + "，" + result.warning, warning: true })
      setNotice("")
    } else {
      setNotice(message)
    }
  }

  /**
   * 从页面内的任务入口切换工作区，同时移动键盘焦点
   * @param next 目标页面
   * @param target 需要直达的隧道视图
   */
  function handleNavigate(next: string, target?: "local" | "account") {
    if (target) {
      setView(target)
    }
    setPage(next)
    requestAnimationFrame(() => document.querySelector<HTMLElement>('.nav [aria-selected="true"]')?.focus())
  }

  const refresh = <Button aria-label="刷新数据" title="刷新数据" className="icon-button" disabled={busy} onClick={handleRefresh}>
    <RefreshCw size={16} className={loading ? "refreshing" : ""}/>
  </Button>
  // 配置入口统一返回连接设置
  const handleSettings = () => handleNavigate("设置")

  /**
   * 启动器在日志内标记隧道名称
   * @param name 从本机控制带入的名称
   */
  function handleLogs(name = "") {
    setLogQuery(name)
    handleNavigate("日志")
  }

  return (
    <Tabs className="shell" orientation={small ? "horizontal" : "vertical"} value={page} onValueChange={value => {
      if (!value) return
      if (value === "隧道") {
        setView(state?.pid ? "local" : "account")
      }
      setLogQuery("")
      setPage(value)
    }}>
      <aside>
        <ScrollRegion className="nav-scroll">
          <TabsList aria-label="功能导航" className="nav">
            {pages.map(([name, Icon]) => <TabsTab key={name} value={name}><Icon size={18} aria-hidden="true"/><span>{name}</span></TabsTab>)}
          </TabsList>
        </ScrollRegion>
      </aside>
      <main key={page} className={page === "日志" ? "log-workspace" : undefined}>
        <ScrollRegion className="page-scroll">
          {notice && <div className="notice" role="status"><CircleCheck size={17}/>{notice}</div>}
          {report && <div className={report.warning ? "alert" : "notice"} role={report.warning ? "alert" : "status"}>
            {report.warning ? <CircleAlert size={17}/> : <CircleCheck size={17}/>}
            <span className="whitespace-pre-line">{report.text}</span>
            <Button className="icon-button" aria-label="关闭操作提醒" onClick={() => setReport(undefined)}><X size={15}/></Button>
          </div>}
          {(problem || state?.failure) && <div className="alert" role="alert">
            <CircleAlert size={17}/>{problem || state?.failure}
            {problem && state && <Button className="icon-button" aria-label="关闭错误提示" onClick={() => setDismissed(error)}><X size={15}/></Button>}
          </div>}
          {["隧道","节点"].includes(page) && network?.warnings.map((message, i) => <p key={message + i} className="alert">{message}</p>)}
          {!state ? <><PageHeader title={page} refresh={refresh}/>
            <EmptyState icon={Activity} title={error ? "暂时无法连接管理服务" : "正在读取启动器状态"}/>
          </> : <PreferencesContext value={preferences}>
            <TabsPanel value="概览"><Overview state={state} network={network} busy={busy} refresh={refresh} onRun={handleRun}
              onSettings={handleSettings} onLogs={() => handleLogs()} onTunnels={target => handleNavigate("隧道", target)}/></TabsPanel>
            <TabsPanel value="隧道"><Tunnels state={state} network={network} networkFailed={networkFailed} busy={busy} refresh={refresh}
              view={view} onViewChange={setView} onRun={handleRun} onLogs={handleLogs} onSettings={handleSettings} onOverview={() => handleNavigate("概览")}/></TabsPanel>
            <TabsPanel value="节点"><Nodes network={network} configured={state.configured} failed={networkFailed} refresh={refresh} onSettings={handleSettings}/></TabsPanel>
            <TabsPanel value="证书"><Certificates certificates={state.certificates} providers={state.providers} tunnels={network?.tunnels ?? []} refresh={refresh} onRun={handleRun}/></TabsPanel>
            <TabsPanel value="日志" className="log-page"><Logs logs={state.logs} initialQuery={logQuery} refresh={refresh}/></TabsPanel>
            <TabsPanel value="设置"><Settings state={state} onRun={handleRun} refresh={refresh} onConnected={() => handleNavigate("隧道", "account")}/></TabsPanel>
          </PreferencesContext>}
        </ScrollRegion>
      </main>
      <ConfirmDialog/>
    </Tabs>
  )
}
