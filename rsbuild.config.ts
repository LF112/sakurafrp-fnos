import { defineConfig } from "@rsbuild/core"
import { pluginReact } from "@rsbuild/plugin-react"
import { name } from "./package.json"

export default defineConfig({
  plugins: [pluginReact()],
  html: { title: "SakuraFrp", favicon: "./src/sakura.svg", meta: { viewport: "width=device-width, initial-scale=1" } },
  output: { assetPrefix: "/app/" + name + "/" },
  source: { entry: { index: "./src/main.tsx" } },
})
