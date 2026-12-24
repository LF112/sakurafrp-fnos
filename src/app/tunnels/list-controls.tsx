import {
  Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuItemIndicator, MenuRadioGroup, MenuRadioItem,
  MenuSeparator, MenuTrigger,
} from "@ui-sdk/react/menu"
import { ArrowDownWideNarrow, ArrowUpWideNarrow, ListFilter } from "lucide-react"
import { usePreferences } from "../preferences"
import { ScrollRegion } from "../scroll-region"

interface Props {
  protocol: string // 隧道协议分组
  onlyStars: boolean // 限定为常用隧道
  onlyActive: boolean // 限定为运行中或在线
  local: boolean // 当前视图是否为本机
  onProtocol: (value: string) => void // 切换协议
  onStars: (value: boolean) => void // 切换星标筛选
  onActive: (value: boolean) => void // 切换状态筛选
  onReset: () => void // 清除当前关键字和筛选
}

export function ListControls({ protocol, onlyStars, onlyActive, local, onProtocol, onStars, onActive, onReset }: Props) {
  const { sort, descending, pin, change } = usePreferences()
  const count = Number(protocol !== "全部协议") + Number(onlyStars) + Number(onlyActive)
  const Direction = descending ? ArrowUpWideNarrow : ArrowDownWideNarrow
  return <>
    <Menu>
      <MenuTrigger aria-label="排序隧道" title={"按" + sort + (descending ? "倒序" : "排序")}>
        <Direction size={15}/>{sort === "运行状态" ? "排序" : sort}
      </MenuTrigger>
      <MenuContent align="end">
        <ScrollRegion className="popup-scroll">
          <MenuRadioGroup value={sort} aria-label="排序依据" onValueChange={value => change({ sort: value })}>
            {["运行状态", "名称", "编号", "节点", "类型"].map(name => <MenuRadioItem key={name} value={name}>
              <MenuItemIndicator/>{name}
            </MenuRadioItem>)}
          </MenuRadioGroup>
          <MenuSeparator/>
          <MenuCheckboxItem value="descending" checked={descending} onCheckedChange={value => change({ descending: value })}>
            <MenuItemIndicator/>倒序排列
          </MenuCheckboxItem>
          <MenuCheckboxItem value="pin" checked={pin} onCheckedChange={value => change({ pin: value })}>
            <MenuItemIndicator/>星标置顶
          </MenuCheckboxItem>
        </ScrollRegion>
      </MenuContent>
    </Menu>
    <Menu>
      <MenuTrigger className={count ? "filtered" : ""} aria-label="筛选隧道"><ListFilter size={15}/>筛选{count > 0 && " " + count}</MenuTrigger>
      <MenuContent align="end">
        <ScrollRegion className="popup-scroll">
          <MenuRadioGroup value={protocol} aria-label="协议分组" onValueChange={onProtocol}>
            {["全部协议", "TCP / UDP", "HTTP / HTTPS", "其他"].map(name => <MenuRadioItem key={name} value={name}>
              <MenuItemIndicator/>{name}
            </MenuRadioItem>)}
          </MenuRadioGroup>
          <MenuSeparator/>
          <MenuCheckboxItem value="stars" checked={onlyStars} onCheckedChange={onStars}><MenuItemIndicator/>仅看星标</MenuCheckboxItem>
          <MenuCheckboxItem value="active" checked={onlyActive} onCheckedChange={onActive}>
            <MenuItemIndicator/>{local ? "仅看运行中" : "仅看在线"}
          </MenuCheckboxItem>
          <MenuSeparator/>
          <MenuItem value="reset" onSelect={onReset}>清除筛选</MenuItem>
        </ScrollRegion>
      </MenuContent>
    </Menu>
  </>
}
