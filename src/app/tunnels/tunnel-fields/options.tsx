import { useState } from "react"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Switch, SwitchThumb } from "@ui-sdk/react/switch"
import { Textarea } from "@ui-sdk/react/textarea"
import { Choice } from "../../choice"
import { usePreferences } from "../../preferences"

interface Props {
  protocol: string // 仅显示当前协议支持的选项
  initial: string // 服务端公开的原始参数
}

// 选用默认策略时省略对应参数
const modes = { default: "自动探测", http: "HTTP 反代", https: "HTTPS 反代", passthrough: "TLS 直通" }
const policies = { loose: "宽松 · 允许回退", exist: "仅已有证书", strict: "仅预加载证书" }
const redirects = { "0": "关闭", "301": "301 永久重定向", "302": "302 临时重定向" }

export function Options({ protocol, initial }: Props) {
  const { advanced } = usePreferences()
  const [text, setText] = useState(initial)
  const [typingDomain, setTypingDomain] = useState(false)
  const https = ["tcp", "https", "etcp"].includes(protocol)
  const bandwidth = ["tcp", "https", "udp"].includes(protocol)
  const ipFilter = bandwidth || protocol === "http"
  const options = new Map<string, string>()
  for (const line of text.split("\n")) {
    const index = line.indexOf("=")
    if (index < 0) continue
    options.set(line.slice(0, index).trim().toLowerCase(), line.slice(index + 1).trim())
  }
  const domains = options.get("auto_https") ?? ""

  /**
   * 表单与文本共用一份配置，保留未修改项的顺序和取值
   * @param changes 待更新的配置，空值表示移除该行
   */
  function handleOptions(changes: Record<string, string>) {
    const lines = text.split("\n").filter(line => line.trim() && !Object.hasOwn(changes, line.split("=", 1)[0].trim().toLowerCase()))
    for (const [key, value] of Object.entries(changes)) {
      if (value) {
        lines.push(key + " = " + value)
      }
    }
    setText(lines.join("\n"))
  }

  return <>
    {protocol === "https" && <Choice name="redirect" label="HTTP 跳转到 HTTPS" items={redirects}
      value={options.get("force_https") || "0"} onChange={value => handleOptions({ force_https: value === "0" ? "" : value })}/>}
    {https && <label className="option-switch">自动 HTTPS
      <Switch checked={Boolean(domains)} onCheckedChange={checked => handleOptions(checked
        ? { auto_https: "auto" } : { auto_https: "", auto_https_mode: "", auto_https_policy: "" })}><SwitchThumb/></Switch>
    </label>}
    {https && domains && <>
      <Field name="domains">
        <FieldLabel>证书域名</FieldLabel>
        <Input value={domains === "auto" && !typingDomain ? "" : domains} placeholder="留空自动选择，多个域名用英文逗号分隔"
          onBlur={() => setTypingDomain(false)} onValueChange={value => {
            setTypingDomain(Boolean(value))
            handleOptions({ auto_https: value || "auto" })
          }}/>
      </Field>
      <div className="option-pair">
        <div className="tunnel-protocol">
          <Choice name="mode" label="工作模式" value={options.get("auto_https_mode") || "default"} items={modes}
            onChange={value => handleOptions({ auto_https_mode: value === "default" ? "" : value })}/>
        </div>
        <div className="tunnel-protocol">
          <Choice name="policy" label="证书加载策略" value={options.get("auto_https_policy") || "loose"} items={policies}
            onChange={value => handleOptions({ auto_https_policy: value === "loose" ? "" : value })}/>
        </div>
      </div>
    </>}
    <Collapsible className="tunnel-details" defaultOpen={advanced || Boolean(initial)}>
      <CollapsibleTrigger>高级参数</CollapsibleTrigger>
      <CollapsiblePanel keepMounted><div className="fields">
        {bandwidth && <Field name="bandwidth">
          <FieldLabel>带宽限制</FieldLabel>
          <Input value={options.get("bandwidth_limit") ?? ""} placeholder="如 2MB 或 512KB，留空不限速"
            onValueChange={value => handleOptions({ bandwidth_limit: value })}/>
        </Field>}
        {ipFilter && <div className="fields">
          <div className="option-pair">
            <Field name="whitelist">
              <FieldLabel>IP 白名单</FieldLabel>
              <Input value={options.get("whitelist_ip") ?? ""} placeholder="如 192.0.2.0/24"
                onValueChange={value => handleOptions({ whitelist_ip: value })}/>
            </Field>
            <Field name="blacklist">
              <FieldLabel>IP 黑名单</FieldLabel>
              <Input value={options.get("blacklist_ip") ?? ""} placeholder="如 192.0.2.10"
                onValueChange={value => handleOptions({ blacklist_ip: value })}/>
            </Field>
          </div>
          <small>多个地址用英文逗号分隔，设置白名单后仅允许匹配的 IP，黑名单优先</small>
        </div>}
        <Field name="options">
          <FieldLabel>额外参数</FieldLabel>
          <Textarea autoResize rows={3} spellCheck={false} value={text} onValueChange={setText} placeholder="每行一项，格式为 参数名 = 值"/>
        </Field>
        <small>与上方选项同步，原有隐藏参数会保留　<a href="https://doc.natfrp.com/frpc/manual.html" target="_blank" rel="noreferrer">参数说明</a></small>
      </div></CollapsiblePanel>
    </Collapsible>
  </>
}
