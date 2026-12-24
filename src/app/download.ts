/**
 * 将浏览器中的日志或配置备份下载到本地
 * @param content 文件内容
 * @param extension 文件后缀
 */
export function download(content: Blob, extension: "age" | "log") {
  const url = URL.createObjectURL(content)
  const link = document.createElement("a")
  link.href = url
  link.download = "sakurafrp-" + new Date().toISOString().slice(0, 10) + "." + extension
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
