import { name } from "../package.json"

// 飞牛统一网关的公开路径不接受包名中的点号
export const gatewayPrefix = "/app/" + name.replaceAll(".", "-")
