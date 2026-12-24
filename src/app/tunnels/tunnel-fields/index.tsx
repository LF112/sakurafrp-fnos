import { Fragment, useState } from "react"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input, InputGroup } from "@ui-sdk/react/input"
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu"
import { ChevronDown } from "lucide-react"
import type { Tunnel } from "../../api"
import { ScrollRegion } from "../../scroll-region"
import { Access } from "./access"
import { Options } from "./options"

interface Props {
  protocol: string // WOL 无需本地转发
  initial?: Tunnel // 编辑时使用打开弹窗时的配置
  remotePort?: string // 已指定的 TCP 或 UDP 公网端口
}

// 端口预设只填写本地服务，不更改公网端口
const ports = [
  ["飞牛桌面", "5666"], ["飞牛 HTTPS", "5667"], ["HTTP", "80"], ["HTTPS", "443"], ["SSH / SFTP", "22"],
  ["远程桌面", "3389"], ["群晖 DSM HTTPS", "5001"], ["Minecraft Java", "25565"], ["泰拉瑞亚", "7777"],
]
const udpPorts = [["Minecraft 基岩版", "19132"], ["Steam 游戏服务", "27015"]]

export function TunnelFields({ protocol, initial, remotePort = initial?.remote ?? "" }: Props) {
  const [port, setPort] = useState(initial ? String(initial.local_port) : "")
  const presets = protocol === "udp" || protocol === "eudp" ? udpPorts : ports
  return <>
    {protocol !== "wol" && <div className="tunnel-endpoint local-endpoint">
      <Field name="local_ip">
        <FieldLabel>本地地址</FieldLabel>
        <Input required defaultValue={initial?.local_ip ?? "127.0.0.1"} placeholder="IP 或主机名"/>
      </Field>
      <Field name="local_port">
        <FieldLabel>本地端口</FieldLabel>
        <InputGroup className="port-input">
          <Input required inputMode="numeric" pattern="[0-9]{1,5}" value={port} onValueChange={setPort}/>
          <Menu onAction={value => setPort(value === "public" ? remotePort : value)}>
            <MenuTrigger className="icon-button" aria-label="常用端口" title="常用端口"><ChevronDown size={15}/></MenuTrigger>
            <MenuContent align="end">
              <ScrollRegion className="popup-scroll">
                {(protocol === "tcp" || protocol === "udp") && <MenuItem value="public" disabled={!remotePort}>
                  填入公网端口<small className="ml-auto">{remotePort || "需先指定"}</small>
                </MenuItem>}
                {presets.map(([service, value]) => <MenuItem key={value} value={value}>{service}<small className="ml-auto">{value}</small></MenuItem>)}
              </ScrollRegion>
            </MenuContent>
          </Menu>
        </InputGroup>
      </Field>
    </div>}
    <Field name="note">
      <FieldLabel>备注</FieldLabel>
      <Input defaultValue={initial?.note} placeholder="可选"/>
    </Field>
    <Fragment key={protocol}>
      {["tcp", "https", "etcp", "wol"].includes(protocol) &&
        <Access configured={Boolean(initial?.hasPass)} wol={protocol === "wol"}/>}
      <Options initial={initial?.options ?? ""} protocol={protocol}/>
    </Fragment>
  </>
}
