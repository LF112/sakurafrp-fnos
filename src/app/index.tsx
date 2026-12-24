import { useEffect, useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { Cable, CircleAlert, CircleCheck, RefreshCw, ScrollText, Server, Settings2, ShieldCheck, X } from "lucide-react"
import icon from "../sakura.svg"
import { request, type Network, type State } from "./api"
import { Tunnels } from "./tunnels"
import { Nodes } from "./nodes"
import { Certificates } from "./certificates"
import { Settings } from "./settings"

// 飞牛窗口缩小时切换为顶部标签
const compact = window.matchMedia("(max-width: 720px)")
const pages = [
  ["隧道", Cable],
  ["节点", Server],
  ["证书", ShieldCheck],
  ["日志", ScrollText],
  ["设置", Settings2],
] as const

export function App() {
  const [small, setSmall] = useState(compact.matches)
  const [page, setPage] = useState("隧道")
  const [state, setState] = useState<State>()
  const [network, setNetwork] = useState<Network>()
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)

  /**
   * 本地状态刷新频率高于云端数据
   * @param remote 是否同步隧道和节点
   */
  async function refresh(remote = false) {
    if (remote) {
      setLoading(true)
    }
    try {
      const snapshot: State = await (await request("state")).json()
      setState(snapshot)
      if (remote && snapshot.configured) {
        setNetwork(await (await request("network")).json())
      }
      setError("")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "刷新失败")
    } finally {
      if (remote) {
        setLoading(false)
      }
    }
  }

  useEffect(() => {
    const handleSize = () => setSmall(compact.matches)
    compact.addEventListener("change", handleSize)
    void refresh(true)
    const timer = window.setInterval(() => {
      if (document.hidden) return
      void refresh()
    }, 8000)
    const remoteTimer = window.setInterval(() => {
      if (document.hidden) return
      void refresh(true)
    }, 60000)
    return () => {
      compact.removeEventListener("change", handleSize)
      window.clearInterval(timer)
      window.clearInterval(remoteTimer)
    }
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
    setBusy(true)
    try {
      await request(path, data)
      setNotice(message)
      void refresh(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Tabs className="shell" orientation={small ? "horizontal" : "vertical"} value={page} onValueChange={value => setPage(value ?? "隧道")}>
      <aside>
        <div className="brand"><img width="33" height="33" src={icon} alt="" />SakuraFrp</div>
        <TabsList aria-label="SakuraFrp" className="nav">
          {pages.map(([name, Icon]) => (
            <TabsTab key={name} value={name}><Icon size={18} />{name}</TabsTab>
          ))}
        </TabsList>
        {state && <div className="sidebar-foot">
          <span className={state.pid ? "online" : "muted"}><i className="dot" />{state.pid ? "运行中" : "已停止"}</span>
          <span className="muted">启动器 {state.settings.version || "3.1.9"}</span>
        </div>}
      </aside>
      <main>
        <header>
          <h1>{page}</h1>
          <Button aria-label="刷新数据" title="刷新" className="icon-button" disabled={loading || busy} onClick={() => refresh(true)}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </Button>
        </header>
        {notice && <div className="notice" role="status"><CircleCheck size={17}/>{notice}</div>}
        {(error || state?.failure) && <div className="alert" role="alert">
          <CircleAlert size={17}/>{error || state?.failure}
          {error && <Button className="icon-button" aria-label="关闭错误提示" onClick={() => setError("")}><X size={15}/></Button>}
        </div>}
        {!state && !error && <p className="empty">正在读取配置…</p>}
        {state && <>
          {["隧道","节点"].includes(page) && network?.warnings.map((text, i) => (
            <p key={text + i} className="alert">{text}</p>
          ))}
          <TabsPanel value="隧道">
            <Tunnels state={state} network={network} busy={busy} onRun={handleRun} onSettings={() => setPage("设置")} />
          </TabsPanel>
          <TabsPanel value="节点"><Nodes network={network} configured={state.configured} /></TabsPanel>
          <TabsPanel value="证书"><Certificates certificates={state.certificates} tunnels={network?.tunnels ?? []} onRun={handleRun} /></TabsPanel>
          <TabsPanel value="日志">
            <div className="toolbar"><h2>启动器日志</h2><span>最近 {state.logs.length} 行</span></div>
            <pre className="logs" data-agent-hidden>{[...state.logs].reverse().join("\n") || "暂无日志"}</pre>
          </TabsPanel>
          <TabsPanel value="设置">
            <Settings state={state} onRun={handleRun} />
          </TabsPanel>
        </>}
      </main>
    </Tabs>
  )
}
