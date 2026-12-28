import { useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { Cable, CloudDownload, KeyRound, Play, Server } from "lucide-react"
import { type LocalTunnel, type Network, type Run, type State, type Tunnel } from "../api"
import { PageHeader } from "../page-header"
import { usePreferences } from "../preferences"
import { SearchBox } from "../search-box"
import { EmptyState } from "../empty-state"
import { ForwardRoute } from "./forward-route"
import { TunnelIdentity } from "./tunnel-identity"
import { ask } from "../confirm-dialog"
import { CreateTunnel } from "./create-tunnel"
import { LocalTunnels } from "./local-tunnels"
import { TunnelActions } from "./tunnel-actions"
import { ListControls } from "./list-controls"
import { connection } from "./connection"

interface Props {
  state: State // 本地启动器状态
  network?: Network // 账户隧道和节点
  networkFailed: boolean // 账户请求失败
  busy: boolean // 是否正在处理操作
  onRun: Run // 管理操作
  view: string // 当前隧道视图
  onViewChange: (value: string) => void // 切换本机或账户
  onOverview: () => void // 返回概览管理启动器
  onLogs: (name: string) => void // 查看隧道日志
  refresh: ReactNode // 刷新入口
  onSettings: () => void // 打开设置
}

// 同名隧道按编号稳定排序，含数字的名称按自然顺序比较
const names = new Intl.Collator("zh-CN", { numeric: true })

export function Tunnels({ state, network, networkFailed, busy, view, onViewChange, refresh, onRun, onSettings, onOverview, onLogs }: Props) {
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const [protocol, setProtocol] = useState("全部协议")
  const [onlyStars, setOnlyStars] = useState(false)
  const [onlyActive, setOnlyActive] = useState(false)
  const { stars, pin, sort, descending, noteFirst, change } = usePreferences()
  const keyword = query.trim().toLowerCase()
  const filtered = onlyStars || onlyActive || protocol !== "全部协议"
  const selected = state.settings.auto_start_tunnels ?? []
  const local = Object.values(state.local ?? {})
  const nodes = new Map(network?.tunnels.map(t => [t.id, network.nodes[t.node]]))
  const tunnels = network?.tunnels.filter(matches).sort(compare) ?? []

  // 新建或清除筛选后恢复完整列表，保留排序偏好
  function handleReset() {
    setQuery("")
    setProtocol("全部协议")
    setOnlyStars(false)
    setOnlyActive(false)
  }

  /**
   * 本机只统计正在转发的隧道，账户视图包含其他设备的连接
   * @param t 当前视图的隧道
   */
  function active(t: LocalTunnel | Tunnel) {
    return "state" in t ? t.state === 2 : t.online
  }

  /**
   * 分别搜索启动器快照和云端列表
   * @param t 对应视图中的隧道
   */
  function matches(t: LocalTunnel | Tunnel) {
    const group = ["http", "https"].includes(t.type) ? "HTTP / HTTPS" : ["tcp", "udp"].includes(t.type) ? "TCP / UDP" : "其他"
    if (protocol !== "全部协议" && protocol !== group || onlyStars && !stars.includes(t.id) || onlyActive && !active(t)) {
      return false
    }
    const address = t.type === "wol" ? "" : t.local_ip + ":" + t.local_port
    const node = nodes.get(t.id)
    return [t.name, "#" + t.id, t.type, t.note, t.remote, address, node?.name, node?.host, connection(t, node?.host)]
      .join(" ").toLowerCase().includes(keyword)
  }

  /**
   * 星标置顶独立于正序和倒序
   * @param a 第一条隧道
   * @param b 第二条隧道
   */
  function compare(a: LocalTunnel | Tunnel, b: LocalTunnel | Tunnel) {
    if (pin && stars.includes(a.id) !== stars.includes(b.id)) {
      return stars.includes(a.id) ? -1 : 1
    }
    let order = 0
    if (sort === "运行状态") {
      order = Number(active(b)) - Number(active(a))
    } else if (sort === "名称") {
      order = names.compare(noteFirst && a.note || a.name, noteFirst && b.note || b.name)
    } else if (sort === "类型") {
      order = names.compare(a.type, b.type)
    } else if (sort === "节点") {
      order = names.compare(nodes.get(a.id)?.name ?? "", nodes.get(b.id)?.name ?? "")
    }
    return (order || a.id - b.id) * (descending ? -1 : 1)
  }

  /**
   * 启动器运行时以本机快照为准，刚启动时回退到自启清单
   * @param id 隧道编号
   */
  function enabled(id: number) {
    return state.local?.[id]?.enabled ?? selected.includes(id)
  }

  /**
   * 启动器会同步保存启用状态，停止单条隧道前提示远程访问风险
   * @param id 隧道编号
   * @param checked 是否启用
   */
  async function handleToggle(id: number, checked: boolean) {
    if (state.pid && !checked && !await ask({
      title: "停止本机隧道 #" + id + "？",
      description: "此隧道将断开连接并关闭本机自启",
      action: "停止隧道",
      danger: true,
    })) return
    setError("")
    try {
      const action = state.pid ? checked ? "已请求启动" : "已请求停止" : checked ? "已开启自启" : "已关闭自启"
      await onRun("tunnel", { id, enabled: checked }, action + " · #" + id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "隧道操作失败")
    }
  }

  /**
   * 由本机管理器完成停启，页面断开后仍能继续
   * @param tunnel 要重启的本机隧道
   */
  async function handleRestart(tunnel: LocalTunnel) {
    if (!await ask({
      title: "重启本机隧道「" + tunnel.name + "」#" + tunnel.id + "？",
      description: "通过此隧道的连接将短暂中断，其他隧道不受影响",
      action: "确认重启",
    })) return
    setError("")
    try {
      await onRun("tunnel/restart", { id: tunnel.id }, "已请求重启 · #" + tunnel.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "隧道重启失败")
    }
  }

  // 让启动器重新读取账户隧道，保留当前进程
  async function handleReload() {
    setError("")
    try {
      await onRun("tunnel/reload", {}, "已同步本机隧道")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "同步失败")
    }
  }

  /**
   * 删除影响所有设备，同时移除本机自启
   * @param tunnel 待删除的云端隧道
   */
  async function handleDelete(tunnel: Tunnel) {
    if (!await ask({
      title: "删除隧道「" + tunnel.name + "」#" + tunnel.id + "？",
      description: "将从账户永久删除此隧道，所有设备的公网入口将失效" + (enabled(tunnel.id) ? "，并移出本机自启" : ""),
      action: "永久删除",
      danger: true,
    })) return
    setError("")
    try {
      await onRun("tunnel/delete", { id: tunnel.id }, "已删除隧道 #" + tunnel.id)
      if (stars.includes(tunnel.id)) {
        change({ stars: stars.filter(id => id !== tunnel.id) })
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除失败")
    }
  }

  return <>
    <PageHeader title="隧道" refresh={refresh} search={state.configured && <SearchBox label="搜索隧道" placeholder="搜索名称、编号、节点或地址" value={query} onChange={setQuery}/>}>
      {network && <CreateTunnel network={network} onRun={onRun} onCreated={() => {
        handleReset()
        onViewChange("account")
      }}/>}
    </PageHeader>
    {error && <p className="alert" role="alert">{error}</p>}
    {state.configured ? <Tabs className="workspace" value={view} onValueChange={value => onViewChange(value ?? "local")}>
      <div className="view-bar">
        <TabsList className="subnav" aria-label="隧道视图">
          <TabsTab value="local">本机控制{state.local && <span>{local.length}</span>}</TabsTab>
          <TabsTab value="account">账户隧道{network && <span>{network.tunnels.length}</span>}</TabsTab>
        </TabsList>
        <div className="actions">
          <ListControls protocol={protocol} onlyStars={onlyStars} onlyActive={onlyActive} local={view === "local"}
            onProtocol={setProtocol} onStars={setOnlyStars} onActive={setOnlyActive} onReset={handleReset}/>
          {view === "local" && state.pid > 0 && <Button onClick={handleReload} disabled={busy} pendingAnnouncement="正在同步隧道"><CloudDownload size={15}/>同步隧道</Button>}
          {view === "account" && !state.pid && selected.length > 0 && <Button className="link" onClick={onOverview}><Play size={14}/>前往概览启动</Button>}
        </div>
      </div>
      {filtered && <div className="active-filter">
        {protocol !== "全部协议" && <span>{protocol}</span>}
        {onlyStars && <span>仅看星标</span>}
        {onlyActive && <span>{view === "local" ? "仅看运行中" : "仅看在线"}</span>}
        <Button className="link" onClick={handleReset}>清除筛选</Button>
      </div>}
      <TabsPanel value="local">
        <LocalTunnels state={state} tunnels={local.filter(matches).sort(compare)} nodes={nodes} busy={busy}
          onToggle={handleToggle} onRestart={handleRestart} onOverview={onOverview} onLogs={onLogs}/>
      </TabsPanel>
      <TabsPanel value="account">
        {network && tunnels.length ? <>
          <p className="summary">{tunnels.length} 条隧道<span>{tunnels.filter(t => t.online).length} 条在线</span>
            {!state.pid && !selected.length ? <span>开启「本机自启」后，前往概览启动</span> :
              <span>{tunnels.filter(t => enabled(t.id)).length} 条本机自启</span>}
          </p>
          <ul className="resources" aria-label="账户隧道">{tunnels.map(t => <li key={t.id} className="resource">
            <div className="resource-head">
              <TunnelIdentity tunnel={t} canStar/>
              <span className={t.online ? "online" : t.status ? "warn" : "muted"}><i className="dot"/>{t.online ? "在线" : t.status ? "受限" : "离线"}</span>
              <div className="actions">
                <label className="switch-label compact-switch">本机自启<Switch aria-label={t.name + " 本机自启"} disabled={busy} checked={enabled(t.id)}
                  onCheckedChange={checked => handleToggle(t.id, checked)} data-agent-confirm="更改本机自启列表"><SwitchThumb/></Switch></label>
                <TunnelActions tunnel={t} network={network} busy={busy} onRun={onRun} onDelete={handleDelete}/>
              </div>
            </div>
            <div className="resource-body"><ForwardRoute tunnel={t} host={network.nodes[t.node]?.host}/><span className="node-ref"><Server size={14}/>{network.nodes[t.node]?.name ?? "#" + t.node}</span></div>
            {Boolean(t.status && t.status_reason) && <p className="restriction warn">{t.status_reason}</p>}
          </li>)}</ul>
        </> : <EmptyState icon={Cable} title={!network ? networkFailed ? "账户隧道加载失败" : "正在同步账户隧道" : !network.tunnelsLoaded ? "账户隧道加载失败" : network.tunnels.length ? "没有匹配的隧道" : "暂无账户隧道"}>
          {network?.tunnelsLoaded && !network.tunnels.length && <p>创建隧道后即可设置本机自启</p>}
        </EmptyState>}
      </TabsPanel>
    </Tabs> : <EmptyState icon={KeyRound} title="尚未连接 SakuraFrp 账户"><Button className="primary" onClick={onSettings}>配置访问密钥</Button></EmptyState>}
  </>
}
