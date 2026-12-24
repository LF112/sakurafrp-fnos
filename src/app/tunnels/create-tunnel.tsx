import { useState } from "react"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Plus } from "lucide-react"
import type { Network, Run } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { NodePicker } from "./node-picker"
import { TunnelFields } from "./tunnel-fields"

interface Props {
  network: Network // 账户可见的节点
  onCreated: () => void // 成功后显示账户列表
  onRun: Run // 管理操作
}

// 平台支持的隧道协议
const protocols = { tcp: "TCP", udp: "UDP", http: "HTTP", https: "HTTPS", wol: "WOL", etcp: "ETCP", eudp: "EUDP" }

export function CreateTunnel({ network, onRun, onCreated }: Props) {
  const [protocol, setProtocol] = useState("tcp")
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
    await onRun("tunnel/create", {
      name: data.get("name"),
      type: protocol,
      node: Number(node),
      local_ip: data.get("local_ip") ?? undefined,
      local_port: protocol === "wol" ? undefined : Number(data.get("local_port")),
      remote: data.get("remote") || undefined,
      note: data.get("note") || undefined,
      options: data.get("options") || undefined,
      access: data.get("access") || undefined,
    }, "已创建隧道")
    onCreated()
  }

  return <ActionDialog className="primary" trigger={<><Plus size={16}/>创建隧道</>} title="创建隧道"
    description="创建后可在列表开启本机自启" submit="创建" onOpen={() => setProtocol("tcp")} onSubmit={handleCreate}>
    <div className="tunnel-endpoint">
      <Field name="name">
        <FieldLabel>隧道名称</FieldLabel>
        <Input required pattern="[A-Za-z0-9_]{3,20}" maxLength={20} title="3 至 20 位字母、数字或下划线" placeholder="3–20 位字母、数字或下划线"/>
      </Field>
      <div className="tunnel-protocol">
        <Choice name="type" label="协议" items={protocols} initial="tcp" onChange={setProtocol} />
      </div>
    </div>
    <NodePicker key={protocol} network={network} protocol={protocol} />
    {web && <Field name="remote">
      <FieldLabel>绑定域名</FieldLabel>
      <Input required placeholder="如 nas.example.com，多个用英文逗号分隔" />
    </Field>}
    {(protocol === "tcp" || protocol === "udp") && <Field name="remote">
      <FieldLabel>公网端口</FieldLabel>
      <Input inputMode="numeric" pattern="[0-9]{1,5}" placeholder="留空由平台分配" />
    </Field>}
    <TunnelFields protocol={protocol} />
  </ActionDialog>
}
