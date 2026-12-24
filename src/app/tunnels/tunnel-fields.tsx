import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Textarea } from "@ui-sdk/react/textarea"
import type { Tunnel } from "../api"

interface Props {
  protocol: string // WOL 无需本地转发
  initial?: Tunnel // 编辑时使用打开弹窗时的配置
}

export function TunnelFields({ protocol, initial }: Props) {
  const details = <>
    <Field name="note">
      <FieldLabel>备注</FieldLabel>
      <Input defaultValue={initial?.note} placeholder="可选" />
    </Field>
    <Field name="options">
      <FieldLabel>额外参数</FieldLabel>
      <Textarea autoResize rows={4} spellCheck={false} defaultValue={initial?.options} placeholder="bandwidth_limit = 2MB" />
    </Field>
    <small>{initial ? "每行一项，认证密码等隐藏参数将保留" : "每行一项，不支持填写认证密码等隐藏参数"}</small>
  </>
  return <>
    {protocol !== "wol" && <div className="tunnel-endpoint">
      <Field name="local_ip">
        <FieldLabel>本地地址</FieldLabel>
        <Input required defaultValue={initial?.local_ip ?? "127.0.0.1"} placeholder="IP 或主机名" />
      </Field>
      <Field name="local_port">
        <FieldLabel>本地端口</FieldLabel>
        <Input required inputMode="numeric" pattern="[0-9]{1,5}" defaultValue={initial && String(initial.local_port)} />
      </Field>
    </div>}
    {initial ? details : <Collapsible className="tunnel-details">
      <CollapsibleTrigger>备注与额外参数</CollapsibleTrigger>
      <CollapsiblePanel keepMounted><div className="fields">{details}</div></CollapsiblePanel>
    </Collapsible>}
  </>
}
