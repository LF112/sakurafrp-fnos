import { useState } from "react"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Textarea } from "@ui-sdk/react/textarea"
import type { Network, Run, Tunnel } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { ask } from "../confirm-dialog"

interface Props {
  tunnel: Tunnel // 当前行
  network: Network // 可迁移的节点
  onRun: Run // 管理操作
}

export function TunnelActions({ tunnel, network, onRun }: Props) {
  // 定时刷新时仍以打开表单时的值判断哪些字段有改动
  const [initial, setInitial] = useState(tunnel)
  const node = network.nodes[tunnel.node]?.name ?? "#" + tunnel.node
  const targets: Record<string, string> = { "": "请选择节点" }
  // 节点标记的第 9 位表示离线，第 2 位表示允许创建隧道
  for (const [id, target] of Object.entries(network.nodes)) {
    if (Number(id) === tunnel.node || target.flag & 512 || !(target.flag & 4)) continue
    targets[id] = "#" + id + "　" + target.name
  }

  /**
   * 只提交修改过的字段，备注变更不影响转发
   * @param data 隧道编辑表单
   */
  async function handleEdit(data: FormData) {
    const changes: Partial<Pick<Tunnel, "note" | "local_ip" | "local_port" | "options">> = {}
    const note = String(data.get("note"))
    const ip = String(data.get("local_ip")).trim()
    const port = Number(data.get("local_port"))
    const options = String(data.get("options")).trim()
    if (initial.type !== "wol" && ip !== initial.local_ip) {
      changes.local_ip = ip
    }
    if (initial.type !== "wol" && port !== initial.local_port) {
      changes.local_port = port
    }
    if (options !== initial.options) {
      changes.options = options
    }
    const reconnect = Object.keys(changes).length > 0
    if (note !== initial.note) {
      changes.note = note
    }
    if (!reconnect && changes.note === undefined) {
      throw new Error("没有需要保存的更改")
    }
    if (reconnect && tunnel.online && !await ask({
      title: "更新在线隧道 #" + tunnel.id + "？",
      description: "新配置可能中断当前连接，保存后如未生效请重连该隧道",
      action: "确认更新",
    })) {
      return false
    }
    await onRun("tunnel/edit", { id: tunnel.id, ...changes }, "已保存隧道配置")
  }

  /**
   * 单独确认目标节点，避免和配置变更一起提交
   * @param data 迁移目标
   */
  async function handleMigrate(data: FormData) {
    const id = String(data.get("node") ?? "")
    if (!id) {
      throw new Error("请选择目标节点")
    }
    if (!await ask({
      title: "迁移隧道 #" + tunnel.id + "？",
      description: node + " → " + targets[id] + "，原公网入口可能失效，请确认有其他访问方式",
      action: "确认迁移",
      danger: true,
    })) {
      return false
    }
    await onRun("tunnel/migrate", { id: tunnel.id, node: Number(id) }, "已迁移隧道，请核对公网入口")
  }

  return <div className="tunnel-actions">
    {tunnel.locks.edit ? <span className="muted">编辑已锁定</span> :
      <ActionDialog className="link" trigger="编辑" title={"编辑隧道 · " + tunnel.name}
        description={"#" + tunnel.id + "　" + tunnel.type.toUpperCase() + "　" + node + "　" + tunnel.remote}
        submit="保存" onOpen={() => setInitial(tunnel)} onSubmit={handleEdit}>
        <Field name="note">
          <FieldLabel>备注</FieldLabel>
          <Input defaultValue={initial.note} placeholder="可选" />
        </Field>
        {initial.type !== "wol" && <div className="tunnel-endpoint">
          <Field name="local_ip">
            <FieldLabel>本地地址</FieldLabel>
            <Input required defaultValue={initial.local_ip} placeholder="IP 或主机名" />
          </Field>
          <Field name="local_port">
            <FieldLabel>本地端口</FieldLabel>
            <Input required inputMode="numeric" pattern="[0-9]{1,5}" defaultValue={String(initial.local_port)} />
          </Field>
        </div>}
        <Field name="options">
          <FieldLabel>额外参数</FieldLabel>
          <Textarea rows={4} spellCheck={false} defaultValue={initial.options} placeholder="bandwidth_limit = 2MB" />
        </Field>
        <small>每行一项，认证密码等隐藏参数将保留</small>
      </ActionDialog>}
    {tunnel.locks.migrate ? <span className="muted">迁移已锁定</span> :
      <ActionDialog className="link" trigger="迁移" title={"迁移隧道 · " + tunnel.name}
        description={"当前节点　" + node + "　·　公网入口可能改变"}
        submit="迁移到此节点" onSubmit={handleMigrate}>
        <Choice name="node" label="目标节点" initial="" items={targets} />
      </ActionDialog>}
  </div>
}
