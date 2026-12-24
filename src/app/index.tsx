import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"

export function App() {
  return (
    <Tabs defaultValue="tunnels">
      <TabsList aria-label="SakuraFrp">
        <TabsTab value="tunnels">隧道</TabsTab>
        <TabsTab value="nodes">节点</TabsTab>
      </TabsList>
      <TabsPanel value="tunnels">隧道列表</TabsPanel>
      <TabsPanel value="nodes">节点状态</TabsPanel>
    </Tabs>
  )
}
