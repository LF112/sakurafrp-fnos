import type { ReactNode } from "react"

interface Props {
  title: string // 当前工作区名称
  refresh: ReactNode // 刷新本地与账户数据
  search?: ReactNode // 当前资源的筛选入口
  children?: ReactNode // 当前页面的操作
}

export function PageHeader({ title, refresh, search, children }: Props) {
  return <header className="page-head">
    <h1>{title}</h1>
    {search}
    <div className="actions">{refresh}{children}</div>
  </header>
}
