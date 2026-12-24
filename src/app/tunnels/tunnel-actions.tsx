import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { LockKeyhole } from "lucide-react"
import type { Network, Run, Tunnel } from "../api"
import { ActionDialog } from "../action-dialog"
import { ask } from "../confirm-dialog"
import { NodePicker } from "./node-picker"
import { TunnelFields } from "./tunnel-fields"

interface Props {
  tunnel: Tunnel // 当前行
  network: Network // 可迁移的节点
  busy: boolean // 管理操作进行中
  onRun: Run // 管理操作
  onDelete: (tunnel: Tunnel) => Promise<void> // 确认删除和自启影响
}

// 锁定项和平台字段一一对应
const locks = [["edit", "编辑"], ["migrate", "迁移"], ["delete", "删除"]] as const

export function TunnelActions({ tunnel, network, busy, onRun, onDelete }: Props) {
  // 定时刷新时仍以打开表单时的值判断哪些字段有改动
  const [initial, setInitial] = useState(tunnel)
  const node = network.nodes[tunnel.node]?.name ?? "#" + tunnel.node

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
    const target = network.nodes[Number(id)]
    if (!id || !target) {
      throw new Error("请选择目标节点")
    }
    if (!await ask({
      title: "迁移隧道 #" + tunnel.id + "？",
      description: node + " → #" + id + "　" + target.name + "，原公网入口可能失效，请确认有其他访问方式",
      action: "确认迁移",
      danger: true,
    })) {
      return false
    }
    await onRun("tunnel/migrate", { id: tunnel.id, node: Number(id) }, "已迁移隧道，请核对公网入口")
  }

  /**
   * 取消勾选须显式提交 false，未改动的锁保留原状
   * @param data 操作锁表单
   */
  async function handleLock(data: FormData) {
    const changes: Partial<Tunnel["locks"]> = {}
    for (const [key] of locks) {
      if (data.has(key) !== initial.locks[key]) {
        changes[key] = data.has(key)
      }
    }
    if (!Object.keys(changes).length) {
      throw new Error("没有需要保存的更改")
    }
    await onRun("tunnel/lock", { id: tunnel.id, ...changes }, "已更新隧道操作锁")
  }

  return <div className="tunnel-actions">
    {tunnel.locks.edit ? <span className="muted"><LockKeyhole size={12}/>编辑<span className="sr-only">已锁定</span></span> :
      <ActionDialog className="link" trigger="编辑" title={"编辑隧道 · " + tunnel.name}
        description={"#" + tunnel.id + "　" + tunnel.type.toUpperCase() + "　" + node + "　" + tunnel.remote}
        submit="保存" onOpen={() => setInitial(tunnel)} onSubmit={handleEdit}>
        <TunnelFields protocol={initial.type} initial={initial} />
      </ActionDialog>}
    {tunnel.locks.migrate ? <span className="muted"><LockKeyhole size={12}/>迁移<span className="sr-only">已锁定</span></span> :
      <ActionDialog className="link" trigger="迁移" title={"迁移隧道 · " + tunnel.name}
        description={"当前节点　" + node + "　·　公网入口可能改变"}
        submit="迁移到此节点" onSubmit={handleMigrate}>
        <NodePicker network={network} protocol={tunnel.type} current={tunnel.node} />
      </ActionDialog>}
    <ActionDialog className="link" trigger="操作锁" title={"操作锁 · " + tunnel.name}
      description="勾选要锁定的操作，取消勾选可解锁" submit="保存" onOpen={() => setInitial(tunnel)} onSubmit={handleLock}>
      {locks.map(([key, label]) => <label key={key} className="flex items-center gap-2">
        <Checkbox name={key} defaultChecked={initial.locks[key]}><CheckboxIndicator /></Checkbox>锁定{label}
      </label>)}
    </ActionDialog>
    {tunnel.locks.delete ? <span className="muted"><LockKeyhole size={12}/>删除<span className="sr-only">已锁定</span></span> :
      <Button className="link delete" disabled={busy} aria-label={"删除隧道 · " + tunnel.name} onClick={() => onDelete(tunnel)}>删除</Button>}
  </div>
}
