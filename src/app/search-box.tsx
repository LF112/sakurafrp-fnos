import { Input, InputClear, InputGroup } from "@ui-sdk/react/input"
import { Search, X } from "lucide-react"

interface Props {
  label: string // 搜索对象
  placeholder: string // 可用的搜索条件
  value: string // 当前关键词
  onChange: (value: string) => void // 更新筛选条件
}

export function SearchBox({ label, placeholder, value, onChange }: Props) {
  return <InputGroup className="search">
    <Search size={15} aria-hidden="true"/>
    <Input type="search" aria-label={label} placeholder={placeholder} value={value} onValueChange={onChange}/>
    <InputClear aria-label={"清空" + label}><X size={14} aria-hidden="true"/></InputClear>
  </InputGroup>
}
