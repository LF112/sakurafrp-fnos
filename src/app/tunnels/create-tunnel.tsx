import { useState } from "react"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Plus } from "lucide-react"
import type { Network, Run } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { ask } from "../confirm-dialog"
import { NodePicker } from "./node-picker"
import { TunnelFields } from "./tunnel-fields"

interface Props {
  network: Network // 账户可见的节点
  onCreated: () => void // 成功后显示账户列表
  onRun: Run // 管理操作
}

interface Companion {
  name: string // 带后缀的隧道名
  type: "tcp" | "udp" // 附加协议
  offset: number // 相对主隧道的公网端口偏移
  local_port: number // 实际转发的本地端口
}

// 平台支持的隧道协议
const protocols = { tcp: "TCP", udp: "UDP", http: "HTTP", https: "HTTPS", wol: "WOL", etcp: "ETCP", eudp: "EUDP" }

// 协议与公网端口偏移，名称后缀同时作为表单字段标识
const companions = [["udp", 0], ["tcp", 1], ["tcp", 2], ["udp", 2]] as const

export function CreateTunnel({ network, onRun, onCreated }: Props) {
  const [protocol, setProtocol] = useState("tcp")
  const [remotePort, setRemotePort] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const web = protocol === "http" || protocol === "https"

  /**
   * 空节点不能转成数字，编号 0 是有效节点
   * @param data 创建表单
   */
  async function handleCreate(data: FormData) {
    const node = data.get("node")
    if (!node) {
      throw new Error("请选择穿透节点")
    }
    const name = String(data.get("name")).trim()
    const port = Number(data.get("local_port"))
    const remote = Number(data.get("remote"))
    const batch: Companion[] = []
    if (protocol === "tcp" && selected.length) {
      if (name.length > 15) {
        throw new Error("批量创建会为隧道名添加后缀，主隧道名称最多 15 位")
      }
      if (network.tunnelsLoaded && network.account && network.tunnels.length + selected.length + 1 > network.account.tunnels) {
        throw new Error("账户隧道配额不足，请减少附加隧道")
      }
      const lines = [name + "　TCP　" + (remote || "自动") + " → " + port]
      for (const [type, offset] of companions) {
        const key = type + offset
        if (!selected.includes(key)) continue
        if (type === "udp" && !(network.nodes[Number(node)].flag & 32)) {
          throw new Error("当前节点不支持 UDP，请重新选择节点或取消附加 UDP")
        }
        const local = data.get(key) ? Number(data.get(key)) : port + offset
        const child = name + "_" + key
        const external = remote ? remote + offset : offset ? "主端口+" + offset : "同端口"
        batch.push({ name: child, type, offset, local_port: local })
        lines.push(child + "　" + type.toUpperCase() + "　" + external + " → " + local)
      }
      if (!await ask({
        title: "创建 " + lines.length + " 条隧道？",
        description: lines.join("\n") + "\n将依次创建，失败时保留已创建的隧道",
        action: "确认创建",
      })) {
        return false
      }
    }
    await onRun("tunnel/create", {
      name,
      type: protocol,
      node: Number(node),
      local_ip: data.get("local_ip") ?? undefined,
      local_port: protocol === "wol" ? undefined : port,
      remote: data.get("remote") || undefined,
      note: data.get("note") || undefined,
      options: data.get("options") || undefined,
      access: data.get("access") || undefined,
      batch: batch.length ? batch : undefined,
    }, "已创建隧道")
    onCreated()
  }

  return <ActionDialog className="primary" trigger={<><Plus size={16}/>创建隧道</>} title="创建隧道"
    description="创建后可在列表开启本机自启" submit={selected.length ? "核对并创建" : "创建"} onOpen={() => {
      setProtocol("tcp")
      setRemotePort("")
      setSelected([])
    }} onSubmit={handleCreate}>
    <div className="tunnel-endpoint">
      <Field name="name">
        <FieldLabel>隧道名称</FieldLabel>
        <Input required pattern="[A-Za-z0-9_]{3,20}" maxLength={20} title="3 至 20 位字母、数字或下划线" placeholder="3–20 位，如 my_nas"/>
      </Field>
      <div className="tunnel-protocol">
        <Choice name="type" label="协议" items={protocols} initial="tcp" onChange={value => {
          setProtocol(value)
          setRemotePort("")
          setSelected([])
        }}/>
      </div>
    </div>
    <NodePicker key={protocol} network={network} protocol={protocol} />
    {web && <Field name="remote">
      <FieldLabel>绑定域名</FieldLabel>
      <Input required placeholder="如 nas.example.com，多个用英文逗号分隔" />
    </Field>}
    {(protocol === "tcp" || protocol === "udp") && <Field name="remote">
      <FieldLabel>公网端口</FieldLabel>
      <Input inputMode="numeric" pattern="[0-9]{1,5}" placeholder="留空由平台分配" value={remotePort} onValueChange={setRemotePort}/>
    </Field>}
    <TunnelFields protocol={protocol} remotePort={remotePort}/>
    {protocol === "tcp" && <Collapsible className="tunnel-details">
      <CollapsibleTrigger>批量创建{selected.length > 0 && " · 附加 " + selected.length + " 条"}</CollapsibleTrigger>
      <CollapsiblePanel keepMounted>
        <small>默认本地端口与公网端口同步递增，可单独指定</small>
        {companions.map(([type, offset]) => {
          const key = type + offset
          const label = type.toUpperCase() + " · " + (offset ? "公网端口 +" + offset : "同公网端口")
          return <div className="batch-row" key={key}>
            <label className="switch-label">
              <Checkbox checked={selected.includes(key)} onCheckedChange={checked =>
                setSelected(checked ? [...selected, key] : selected.filter(id => id !== key))}><CheckboxIndicator/></Checkbox>{label}
            </label>
            {selected.includes(key) && <Input name={key} aria-label={label + " 本地端口"} inputMode="numeric" pattern="[0-9]{1,5}"
              placeholder={offset ? "本地端口 +" + offset : "同本地端口"}/>}
          </div>
        })}
        <small>Moonlight 串流请在<a href="https://www.natfrp.com/remote/v2" target="_blank" rel="noreferrer">官方面板</a>配置 <a href="https://doc.natfrp.com/mux/moonlight.html" target="_blank" rel="noreferrer">Sakura Mux</a></small>
      </CollapsiblePanel>
    </Collapsible>}
  </ActionDialog>
}
