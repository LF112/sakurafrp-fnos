import { createRoot } from "react-dom/client"
import { TrimApp, type PlatformConfig } from "@trimjs/web-app"
import { App } from "./app"
import "./style.css"

const root = document.getElementById("root")
if (root) {
  document.documentElement.lang = "zh-CN"
  void followTheme()
  createRoot(root).render(<App />)
}

// 页面只初始化一次，独立浏览器沿用系统配色
async function followTheme() {
  try {
    const sdk = new TrimApp()
    await sdk.ready()
    if (sdk.isStandaloneWeb) return
    const { theme } = await sdk.getPlatformConfig()
    handleTheme(theme)
    if (sdk.isWeb) {
      await sdk.$on("os/theme", handleTheme)
    }
  } catch (error) {
    console.warn("无法同步飞牛主题", error)
  }
}

/**
 * 在文档根节点统一切换页面、弹窗和原生控件的配色
 * @param theme 飞牛当前主题
 */
function handleTheme(theme: PlatformConfig["theme"]) {
  document.documentElement.dataset.theme = theme
}
