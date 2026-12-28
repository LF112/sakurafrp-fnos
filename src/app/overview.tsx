import { useState, type ReactNode } from "react"
import { Button } from "@ui-sdk/react/button"
import { ArrowDown, ArrowRight, ArrowUp, Cable, ChevronRight, KeyRound, Link2, Play, Power, RotateCw, Route, ScrollText } from "lucide-react"
import sakura from "../sakura.svg"
import { bytes, duration, type Network, type Run, type State } from "./api"
import { ask } from "./confirm-dialog"
import { EmptyState } from "./empty-state"
import { PageHeader } from "./page-header"
import { ForwardRoute } from "./tunnels/forward-route"
import { TunnelIdentity } from "./tunnels/tunnel-identity"

interface Props {
  state: State // 启动器与本机隧道快照
  network?: Network // 账户用量和隧道配额
  busy: boolean // 正在执行管理操作
  refresh: ReactNode // 刷新入口
  onRun: Run // 管理操作
  onSettings: () => void // 配置访问密钥
  onLogs: () => void // 查看运行日志
  onTunnels: (view: "local" | "account") => void // 打开指定的隧道视图
}

export function Overview({ state, network, busy, refresh, onRun, onSettings, onLogs, onTunnels }: Props) {
  const [error, setError] = useState("")
  const account = network?.account
  const running = state.local && state.pid ? Object.values(state.local).filter(t => t.state === 2) : undefined
  const samples = running?.map(t => state.traffic?.[t.id])
  // 快照尚未到齐时避免把局部统计显示为本机总量
  const totals = state.traffic && samples && samples.every(sample => sample !== undefined)
    ? samples.reduce((sum, item) => ({
      connections: sum.connections + item.connections, upload: sum.upload + item.upload, download: sum.download + item.download,
    }), { connections: 0, upload: 0, download: 0 }) : undefined
  const metrics = [
    [Route, "运行中隧道", running?.length ?? "—"],
    [Link2, "当前连接", totals?.connections ?? "—"],
    [ArrowUp, "累计上传", totals ? bytes(totals.upload) : "—"],
    [ArrowDown, "累计下载", totals ? bytes(totals.download) : "—"],
  ] as const

  /**
   * 整机操作前说明所有本机隧道受到的影响
   * @param action 启动器操作
   */
  async function handleService(action: "start" | "stop" | "restart") {
    const label = { start: "启动", stop: "停止", restart: "重启" }[action]
    if (action !== "start" && !await ask({
      title: label + "启动器？",
      description: action === "stop" ? "所有本机隧道将停止，远程访问可能中断" : "所有本机隧道会短暂断开",
      action: "确认" + label, danger: action === "stop",
    })) return
    setError("")
    try {
      await onRun("service", { action }, "已" + label + "启动器")
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "启动器操作失败")
    }
  }

  return <>
    <PageHeader title="运行概览" refresh={refresh}/>
    <section className="launcher" aria-label="本机启动器">
      <div className="launcher-head">
        <img src={sakura} alt="" width="48" height="48"/>
        <div className="launcher-info">
          <div className="title-line"><h2>SakuraFrp 启动器</h2>
            <span className={state.pid ? "online" : "muted"}><i className="dot"/>{state.pid ? "运行中" : "已停止"}</span>
          </div>
          <small>
            <span>v{state.settings.version || "3.1.9"}{state.pid > 0 && "　·　PID " + state.pid}</span>
            {state.pid > 0 && <span>{duration(state.since)}</span>}
          </small>
        </div>
        <div className="actions">
          {!state.configured ? <Button className="primary" onClick={onSettings}><KeyRound size={15}/>配置访问密钥</Button>
            : state.pid ? <>
              <Button disabled={busy} onClick={() => handleService("restart")}><RotateCw size={15}/>重启启动器</Button>
              <Button className="stop" disabled={busy} onClick={() => handleService("stop")}><Power size={15}/>停止启动器</Button>
            </> : <Button className="primary" disabled={busy} onClick={() => handleService("start")}><Play size={15}/>启动启动器</Button>}
        </div>
      </div>
      {state.configured && <dl className="metrics" aria-label="本机运行中隧道的统计">
        {metrics.map(([Icon, label, value]) => <div key={label}>
          <dt><Icon size={15} aria-hidden="true"/>{label}</dt><dd>{value}</dd>
        </div>)}
      </dl>}
    </section>
    {error && <p className="alert" role="alert">{error}</p>}
    {state.configured ? <>
      {account && (account.ban ? <p className="alert" role="alert">{account.ban.title}　{account.ban.reason}</p> :
        <section className="account-usage" aria-label="账户用量">
          <div>
            <strong>{account.name}</strong><small>#{account.id}　{account.group.name}
              {account.group.expires > 0 && " · " + new Date(account.group.expires * 1000).toLocaleDateString("zh-CN") + " 到期"}
            </small>
          </div>
          <dl>
            <div><dt>隧道配额</dt><dd>{network.tunnelsLoaded ? network.tunnels.length : "—"} / {account.tunnels}</dd></div>
            <div><dt>带宽上限</dt><dd>{account.speed}</dd></div>
            <div><dt>今日已用</dt><dd>{bytes(account.traffic[0])}</dd></div>
            <div><dt>剩余流量</dt><dd>{bytes(account.traffic[1])}</dd></div>
          </dl>
        </section>)}
      <div className="section-head"><h2>正在转发</h2>
        <Button className="link" onClick={() => onTunnels("local")}>查看本机隧道<ChevronRight size={15}/></Button>
      </div>
      {running?.length ? <ul className="route-list" aria-label="正在转发的隧道">
        {running.slice(0, 4).map(t => {
          const cloud = network?.tunnels.find(item => item.id === t.id)
          return <li key={t.id}><TunnelIdentity tunnel={t}/><ForwardRoute tunnel={t} host={cloud && network?.nodes[cloud.node]?.host}/></li>
        })}
      </ul> : <EmptyState icon={Route} title={!state.pid ? "启动器已停止" : !running ? "正在读取本机隧道" : "暂无运行中的隧道"}>
        {!state.pid ? <p>启动后会自动连接已开启本机自启的隧道</p> : running && <Button className="link" onClick={() => onTunnels("local")}>管理本机隧道<ArrowRight size={14}/></Button>}
      </EmptyState>}
      <div className="section-foot">
        <Button className="link" onClick={() => onTunnels("account")}><Cable size={15}/>管理账户隧道</Button>
        <Button className="link" onClick={onLogs}><ScrollText size={15}/>查看日志</Button>
      </div>
    </> : <section className="connect-guide">
      <h2>首次使用</h2>
      <ol>
        <li><KeyRound/><span>从 <a href="https://www.natfrp.com/user/" target="_blank" rel="noreferrer">官方面板</a> 复制访问密钥，在设置中保存</span></li>
        <li><Cable/>选择或创建账户隧道，开启「本机自启」</li>
        <li><Route/>在「概览」启动后，复制公网地址访问服务</li>
      </ol>
    </section>}
  </>
}
