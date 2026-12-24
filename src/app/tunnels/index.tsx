import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Input, InputClear, InputGroup } from "@ui-sdk/react/input"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { Activity, ArrowRight, CloudDownload, Play, Power, RotateCw, Search, X } from "lucide-react"
import { duration, type LocalTunnel, type Network, type Run, type State, type Tunnel } from "../api"
import { ask } from "../confirm-dialog"
import { CreateTunnel } from "./create-tunnel"
import { LocalTunnels } from "./local-tunnels"
import { TunnelActions } from "./tunnel-actions"

interface Props {
  state: State // 本地启动器状态
  network?: Network // 账户隧道和节点
  networkFailed: boolean // 账户请求失败
  busy: boolean // 是否正在处理操作
  onRun: Run // 管理操作
  onSettings: () => void // 打开设置
}

export function Tunnels({ state, network, networkFailed, busy, onRun, onSettings }: Props) {
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")
  const keyword = query.trim().toLowerCase()
  const selected = state.settings.auto_start_tunnels ?? []
  const local = Object.values(state.local ?? {})
  const tunnels = network?.tunnels.filter(matches) ?? []

  /**
   * 分别搜索启动器快照和云端列表
   * @param t 对应视图中的隧道
   */
  function matches(t: LocalTunnel | Tunnel) {
    const address = t.type === "wol" ? "" : t.local_ip + ":" + t.local_port
    return [t.name, "#" + t.id, t.type, t.note, t.remote, address].join(" ").toLowerCase().includes(keyword)
  }

  /**
   * 启动器运行时以本机快照为准，刚启动时回退到自启清单
   * @param id 隧道编号
   */
  function enabled(id: number) {
    return state.local?.[id]?.enabled ?? selected.includes(id)
  }

  /**
   * 停止或重启启动器会断开全部隧道
   * @param action 启动器操作
   */
  async function handleService(action: "启动" | "停止" | "重启") {
    const stop = action === "停止"
    if (state.pid && !await ask({
      title: action + "启动器？",
      description: stop ? "所有本机隧道将停止，远程访问可能中断" : "启动器将重启，所有本机隧道会短暂断开",
      action: "确认" + action,
      danger: stop,
    })) return
    setError("")
    try {
      await onRun("service", { action: state.pid ? stop ? "stop" : "restart" : "start" }, "已" + action + "启动器")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "启动器操作失败")
    }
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
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "删除失败")
    }
  }

  return (
    <>
      <section className="service">
        <div className="flex items-center gap-3">
          <div className="activity"><Activity size={23} /></div>
          <div>
            <div className="flex items-center gap-3"><h2>启动器</h2><span className={state.pid ? "online" : "muted"}><i className="dot"/>{state.pid ? "运行中" : "已停止"}</span></div>
            <p>{state.pid ? <><span>PID {state.pid}</span><span>{duration(state.since)}</span></> : state.configured ? "已保存配置" : "尚未配置访问密钥"}</p>
          </div>
        </div>
        <div className="actions">
          {!state.configured ? <Button className="primary" onClick={onSettings}>前往设置<ArrowRight size={15}/></Button> : state.pid ? <>
            <Button className="run" disabled={busy} onClick={() => handleService("重启")}><RotateCw size={16}/>重启<span className="sr-only">启动器</span></Button>
            <Button className="stop" disabled={busy} onClick={() => handleService("停止")}><Power size={16}/>停止<span className="sr-only">启动器</span></Button>
          </> : <Button disabled={busy} className="primary" onClick={() => handleService("启动")}><Play size={16} fill="currentColor"/>启动<span className="sr-only">启动器</span></Button>}
        </div>
      </section>
      {error && <p className="alert" role="alert">{error}</p>}
      {state.configured ? <Tabs className="tunnel-views" defaultValue={state.pid ? "local" : "account"}>
        <div className="tunnel-toolbar">
          <TabsList aria-label="隧道视图">
            <TabsTab value="local">本机控制 {state.local && local.length}</TabsTab>
            <TabsTab value="account">账户隧道 {network?.tunnels.length}</TabsTab>
          </TabsList>
          <div className="tunnel-filter">
            <InputGroup className="search">
              <Search size={16} aria-hidden="true"/>
              <Input type="search" aria-label="搜索隧道" placeholder="搜索名称、编号或地址" value={query} onValueChange={setQuery}/>
              <InputClear aria-label="清空搜索"><X size={15} aria-hidden="true"/></InputClear>
            </InputGroup>
            {state.pid > 0 && <Button className="link" onClick={handleReload} disabled={busy} pendingAnnouncement="正在同步隧道"><CloudDownload size={16}/>同步隧道</Button>}
          </div>
          {network && <div className="actions"><CreateTunnel network={network} onRun={onRun} /></div>}
        </div>
        <TabsPanel value="local">
          <LocalTunnels state={state} tunnels={local.filter(matches)} busy={busy} onToggle={handleToggle}/>
        </TabsPanel>
        <TabsPanel value="account">
          {network && tunnels.length > 0 ? <>
            <p className="tunnel-summary muted">
              <span>{tunnels.filter(t => t.online).length} / {tunnels.length} 在线</span>
              <span>{tunnels.filter(t => enabled(t.id)).length} 条本机自启</span>
            </p>
            <table className="tunnels" aria-label="账户隧道">
              <thead><tr><th>隧道</th><th>节点</th><th>公网 → 本地</th><th>状态</th><th>本机自启</th><th>操作</th></tr></thead>
              <tbody>{tunnels.map(t => <tr key={t.id}>
                <td>
                  <div className="tunnel-name">
                    <strong>{t.name}</strong><span>#{t.id}</span><span>{t.type.toUpperCase()}</span>
                  </div>
                  {t.note && <small>{t.note}</small>}
                </td>
                <td className="tunnel-node">{network.nodes[t.node]?.name ?? "#" + t.node}</td>
                <td className="tunnel-route">
                  {t.remote || "—"}
                  {t.type !== "wol" && <small><ArrowRight size={14}/>{t.local_ip}:{t.local_port}</small>}
                </td>
                <td className="tunnel-state"><span className={t.online ? "online" : t.status ? "warn" : "muted"}><i className="dot" />{t.online ? "在线" : t.status ? "受限" : "离线"}</span></td>
                <td className="tunnel-start">
                  <label>
                    <span>本机自启</span>
                    <Switch aria-label={t.name + " 本机自启"} disabled={busy} checked={enabled(t.id)}
                      onCheckedChange={checked => handleToggle(t.id, checked)} data-agent-confirm="更改本机自启列表">
                      <SwitchThumb/>
                    </Switch>
                  </label>
                </td>
                <td><TunnelActions tunnel={t} network={network} busy={busy} onRun={onRun} onDelete={handleDelete} /></td>
              </tr>)}</tbody>
            </table>
          </> : <p className="empty" role="status">
            {!network ? (networkFailed ? "账户隧道加载失败，请刷新重试" : "正在同步隧道…")
              : !network.tunnels.length ? "暂无账户隧道" : "没有匹配的隧道"}
          </p>}
        </TabsPanel>
      </Tabs> : <p className="empty">配置访问密钥后即可同步隧道</p>}
    </>
  )
}
