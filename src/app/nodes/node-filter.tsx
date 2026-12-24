import {
  Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem,
  MenuSeparator, MenuTrigger,
} from "@ui-sdk/react/menu"
import { ListFilter } from "lucide-react"
import { ScrollRegion } from "../scroll-region"
import { allNodes } from "./catalog"

interface Props {
  filter: typeof allNodes // 当前筛选项
  onChange: (filter: typeof allNodes) => void // 更新节点范围与顺序
  picker?: boolean // 隧道表单固定只显示可用节点
}

// 各能力可以组合筛选
const capabilities = [["web", "支持建站"], ["udp", "支持 UDP"], ["game", "允许公开游戏"], ["available", "仅看可用"]] as const

export function NodeFilter({ filter, onChange, picker }: Props) {
  const count = Number(filter.tier !== allNodes.tier) + Number(filter.region !== allNodes.region)
    + capabilities.filter(([key]) => filter[key]).length
  return <Menu>
    <MenuTrigger className={count ? "filtered" : ""} aria-label="筛选节点">
      <ListFilter size={15}/>筛选{count > 0 && " " + count}
    </MenuTrigger>
    <MenuContent align="end">
      <ScrollRegion className="popup-scroll">
        <MenuRadioGroup aria-label="用户等级" value={filter.tier} onValueChange={tier => onChange({ ...filter, tier })}>
          {["全部等级", "普通", "VIP"].map(tier => <MenuRadioItem key={tier} value={tier}><MenuItemIndicator/>{tier}</MenuRadioItem>)}
        </MenuRadioGroup>
        <MenuSeparator/>
        <MenuRadioGroup aria-label="地区" value={filter.region} onValueChange={region => onChange({ ...filter, region })}>
          {["全部地区", "中国内地", "境外及港澳台"].map(region => <MenuRadioItem key={region} value={region}><MenuItemIndicator/>{region}</MenuRadioItem>)}
        </MenuRadioGroup>
        <MenuSeparator/>
        {capabilities.map(([key, name]) => !(picker && key === "available") &&
          <MenuCheckboxItem key={key} value={key} checked={filter[key]} onCheckedChange={checked => onChange({ ...filter, [key]: checked })}>
            <MenuItemIndicator/>{name}
          </MenuCheckboxItem>)}
        <MenuSeparator/>
        <MenuCheckboxItem value="byLoad" checked={filter.byLoad} onCheckedChange={byLoad => onChange({ ...filter, byLoad })}>
          <MenuItemIndicator/>低负载优先
        </MenuCheckboxItem>
        <MenuItem value="reset" onSelect={() => onChange({ ...allNodes, byLoad: Boolean(picker) })}>重置筛选和排序</MenuItem>
      </ScrollRegion>
    </MenuContent>
  </Menu>
}
