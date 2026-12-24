import {
  Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem,
  MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger,
} from "@ui-sdk/react/menu"
import { ChevronRight, ListFilter } from "lucide-react"
import { ScrollRegion } from "../scroll-region"
import { allNodes, areas, capabilities, describeFilter } from "./catalog"

interface Props {
  filter: typeof allNodes // 当前筛选项
  onChange: (filter: typeof allNodes) => void // 更新节点范围与顺序
  picker?: boolean // 隧道表单固定只显示可用节点
}

// 同一分组内可选择多种线路或状态
const choices = [
  ["lines", "线路", ["三线", "多线", "双线", "电信", "联通", "移动"]],
  ["statuses", "状态", ["可用", "满载", "离线", "无权限"]],
] as const

export function NodeFilter({ filter, onChange, picker }: Props) {
  const count = describeFilter(filter).length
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
        <MenuSub>
          <MenuSubTrigger>{filter.region}<ChevronRight className="ml-auto" size={14}/></MenuSubTrigger>
          <MenuSubContent>
            <ScrollRegion className="popup-scroll">
              <MenuRadioGroup aria-label="地区" value={filter.region} onValueChange={region => onChange({ ...filter, region })}>
                {["全部地区", "中国内地", "境外及港澳台", ...areas.map(([name]) => name)].map(region =>
                  <MenuRadioItem key={region} value={region}><MenuItemIndicator/>{region}</MenuRadioItem>)}
              </MenuRadioGroup>
            </ScrollRegion>
          </MenuSubContent>
        </MenuSub>
        {choices.map(([key, label, values]) => !(picker && key === "statuses") && <MenuSub key={key}>
          <MenuSubTrigger>{label}{filter[key].length > 0 && " " + filter[key].length}<ChevronRight className="ml-auto" size={14}/></MenuSubTrigger>
          <MenuSubContent>
            <ScrollRegion className="popup-scroll">
              {values.map(value => <MenuCheckboxItem key={value} value={value} checked={filter[key].includes(value)}
                onCheckedChange={checked => onChange({ ...filter, [key]: checked ? [...filter[key], value] : filter[key].filter(item => item !== value) })}>
                <MenuItemIndicator/>{value}
              </MenuCheckboxItem>)}
            </ScrollRegion>
          </MenuSubContent>
        </MenuSub>)}
        <MenuSeparator/>
        {capabilities.map(([key, name]) =>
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
