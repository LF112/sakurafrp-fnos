import type { Tunnel } from "../api"

/**
 * Web 隧道每个域名一行，端口隧道使用节点域名连接
 * @param tunnel 当前隧道
 * @param host 账户返回的节点域名
 */
export function connection(tunnel: Pick<Tunnel, "type" | "remote">, host?: string) {
  const { type, remote } = tunnel
  if (type === "http" || type === "https") {
    return remote.split(",").map(domain => domain.trim()).filter(Boolean)
      .map(domain => type + "://" + domain).join("\n")
  }
  if ((type === "tcp" || type === "udp") && host && /^\d+$/.test(remote)) {
    return host + ":" + remote
  }
  return ""
}

/**
 * 使用剪贴板 API，兼容通过局域网 HTTP 访问的飞牛桌面
 * @param text 待复制的连接方式
 */
export async function copyAddress(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const field = document.createElement("textarea")
    field.value = text
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0"
    const focus = document.activeElement
    document.body.append(field)
    field.select()
    try {
      return document.execCommand("copy")
    } catch {
      return false
    } finally {
      field.remove()
      if (focus instanceof HTMLElement) {
        focus.focus({ preventScroll: true })
      }
    }
  }
}
