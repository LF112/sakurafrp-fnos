import type { ReactNode } from "react"
import { ScrollArea, ScrollAreaContent, ScrollAreaScrollbar, ScrollAreaThumb, ScrollAreaViewport } from "@ui-sdk/react/scroll-area"

interface Props {
  className: string // 区域布局
  children: ReactNode // 可滚动的内容
  label?: string // 独立阅读区域的名称
  horizontal?: boolean // 允许查看不换行的宽内容
}

export function ScrollRegion({ className, children, label, horizontal = false }: Props) {
  return <ScrollArea className={className}>
    <ScrollAreaViewport role={label ? "region" : undefined} aria-label={label} style={{ overflowX: horizontal ? "auto" : "hidden" }}>
      <ScrollAreaContent>{children}</ScrollAreaContent>
    </ScrollAreaViewport>
    <ScrollAreaScrollbar><ScrollAreaThumb/></ScrollAreaScrollbar>
    {horizontal && <ScrollAreaScrollbar orientation="horizontal"><ScrollAreaThumb/></ScrollAreaScrollbar>}
  </ScrollArea>
}
