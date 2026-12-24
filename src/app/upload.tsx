import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input"
import { FolderOpen } from "lucide-react"

interface Props {
  name: string // 表单键名
  label: string // 文件类型说明
  accept: string // 文件扩展名
}

export function Upload({ name, label, accept }: Props) {
  return <FileInput name={name} accept={accept} aria-label={label}>
    {({ value }) => <FileInputTrigger aria-label={label} className="file">
      <FolderOpen size={16}/>{value[0]?.name ?? label}
    </FileInputTrigger>}
  </FileInput>
}
