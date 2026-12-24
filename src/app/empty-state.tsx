import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

interface Props {
  icon: LucideIcon // 对应资源图标
  title: string // 当前空状态
  children?: ReactNode // 原因或下一步操作
}

export function EmptyState({ icon: Icon, title, children }: Props) {
  return <div className="empty-state">
    <Icon size={25} aria-hidden="true"/>
    <h3>{title}</h3>
    {children}
  </div>
}
