import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@ui-sdk/react/select"
import { ScrollRegion } from "./scroll-region"

interface Props {
  label: string // 选项名称
  name: string // 表单键名
  items: Record<string, string> // 选项值与文案
  initial: string // 初始选项
  onChange?: (value: string) => void // 选择变更
}

export function Choice({ label, name, items, initial, onChange }: Props) {
  return <Select name={name} defaultValue={initial} onValueChange={value => onChange?.(value ?? initial)}>
    <SelectLabel>{label}</SelectLabel>
    <SelectTrigger><SelectValue /></SelectTrigger>
    <SelectContent>
      <ScrollRegion className="popup-scroll">
        {Object.entries(items).map(([id, text]) => <SelectItem key={id} value={id}>{text}</SelectItem>)}
      </ScrollRegion>
    </SelectContent>
  </Select>
}
