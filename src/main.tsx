import { createRoot } from "react-dom/client"
import { App } from "./app"
import "./style.css"

const root = document.getElementById("root")
if (root) {
  document.documentElement.lang = "zh-CN"
  createRoot(root).render(<App />)
}
