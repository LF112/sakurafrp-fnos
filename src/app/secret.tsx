import { Field, FieldLabel } from "@ui-sdk/react/field"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@ui-sdk/react/password-input"

interface Props {
  name: string // 表单键名
  label: string // 凭据名称
  optional?: boolean // 是否允许保留已有值
}

export function Secret({ name, label, optional }: Props) {
  return <Field name={name}>
    <FieldLabel>{label}</FieldLabel>
    <PasswordInput autoComplete="new-password" required={!optional}>
      <PasswordInputControl placeholder={optional ? "留空保留原值" : undefined}/>
      <PasswordInputToggle aria-label={"显示或隐藏" + label} />
    </PasswordInput>
  </Field>
}
