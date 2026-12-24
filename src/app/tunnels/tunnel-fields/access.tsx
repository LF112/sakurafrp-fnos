import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input"
import { Dices } from "lucide-react"

interface Props {
  configured: boolean // 已有密码不可回显
  wol: boolean // WOL 使用独立的唤醒密码
}

export function Access({ configured, wol }: Props) {
  const [value, setValue] = useState("")
  const [remove, setRemove] = useState(false)
  const label = wol ? "唤醒密码" : "访问密码"

  // 生成适合手动输入的随机密码
  function handleGenerate() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    const random = crypto.getRandomValues(new Uint8Array(24))
    setValue(Array.from(random, byte => alphabet[byte % alphabet.length]).join(""))
  }

  return <div className="access-field">
    <Field name="access" data-agent-hidden>
      <FieldLabel>{label}{configured && " · 已设置"}</FieldLabel>
      <div className="access-input">
        <PasswordInput disabled={remove} autoComplete="new-password" value={value} onValueChange={setValue}>
          <PasswordInputControl placeholder={configured ? "留空保留原值" : "可选"}/>
          <PasswordInputToggle aria-label={"显示或隐藏" + label}/>
        </PasswordInput>
        <Button onClick={handleGenerate} disabled={remove} aria-label={"生成" + label}><Dices size={15}/>生成</Button>
      </div>
    </Field>
    {configured && <label className="switch-label"><Checkbox name="removeAccess" checked={remove} onCheckedChange={checked => setRemove(checked === true)}>
      <CheckboxIndicator/>
    </Checkbox>清除已有{label}</label>}
    {value && !remove && <small>保存后无法查看，请先记下密码</small>}
  </div>
}
