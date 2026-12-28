import { useRef, useState, type ReactNode, type ReactElement } from "react"
import { Button } from "@ui-sdk/react/button"
import { EmptyState } from "../empty-state"
import { PageHeader } from "../page-header"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Folder, Globe, ShieldCheck, Plus, Upload as UploadIcon } from "lucide-react"
import { name } from "../../../package.json"
import type { Certificate, Provider, Run, Tunnel } from "../api"
import { ActionDialog } from "../action-dialog"
import { Choice } from "../choice"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { CertificateRow } from "./certificate-row"
import { ProviderDialog } from "./provider-dialog"
import { ProviderRow } from "./provider-row"
import { providerKinds } from "./provider-kinds"
import { Upload } from "../upload"

// 只折叠启动器自带的三个域名，保留其他同后缀证书
const builtInDomains = new Set(["dx.frp-leg.com", "dx.frp-pen.com", "dx.frp-ski.com"])

interface Props {
  refresh: ReactNode // 刷新入口
  certificates: Certificate[] // 本地证书及任务
  providers: Provider[] // 已保存的 DNS 服务商
  tunnels: Tunnel[] // 账户隧道
  onRun: Run // 管理操作
}

export function Certificates({ certificates, providers, tunnels, refresh, onRun }: Props) {
  const [tab, setTab] = useState("local")
  const dnsTab = useRef<HTMLButtonElement>(null)
  const choices = Object.fromEntries(providers.map(p => [p.id, p.name + " · " + providerKinds[p.kind]]))
  const targets: Record<string, string> = { "0": "仅本地，不修改云端" }
  for (const tunnel of tunnels) {
    if (["https", "tcp"].includes(tunnel.type)) {
      targets[tunnel.id] = tunnel.name + " · " + tunnel.remote + " (#" + tunnel.id + ")"
    }
  }
  const tunnelField = <Choice label="绑定隧道" name="tunnel" items={targets} initial="0" />
  const domainField = <Field name="domain"><FieldLabel>域名</FieldLabel><Input required placeholder="nas.example.com" /></Field>
  const regularRows: ReactElement[] = []
  const builtInRows: ReactElement[] = []
  for (const cert of certificates) {
    const rows = builtInDomains.has(cert.domain) ? builtInRows : regularRows
    rows.push(<CertificateRow key={cert.domain} cert={cert} tunnels={tunnels} tunnelField={tunnelField} onRun={onRun}/>)
  }

  /**
   * 签发成功后由后台安排续期
   * @param data DNS 验证参数
   */
  async function handleIssue(data: FormData) {
    await onRun("acme", {
      domain: data.get("domain"), provider: data.get("provider"),
      tunnel: Number(data.get("tunnel")), agree: data.has("agree"),
    }, "已提交证书申请")
  }

  /**
   * 读取 PEM 文件并交由后端检查域名和密钥
   * @param data 证书和私钥文件
   */
  async function handleImport(data: FormData) {
    const cert = data.get("cert")
    const key = data.get("key")
    if (!(cert instanceof File && key instanceof File && cert.size && key.size)) {
      throw new Error("请选择证书链和私钥")
    }
    await onRun("certificate", {
      action: "import", domain: data.get("domain"), tunnel: Number(data.get("tunnel")),
      cert: await cert.text(), key: await key.text(),
    }, "证书已导入")
  }

  return (
    <Tabs className="workspace certificates" value={tab} onValueChange={value => setTab(value ?? "local")}>
      <PageHeader title="证书" refresh={refresh}>
        {tab === "dns" ? <ProviderDialog onRun={onRun}/> : <>
          <ActionDialog title="导入证书" submit="导入" trigger={<><UploadIcon size={15}/>导入</>}
            description="覆盖同名证书并重启运行中的启动器，选择隧道将更新其 auto_https" onSubmit={handleImport}>
            {domainField}
            <Upload name="cert" label="证书链 (.crt / .pem)" accept=".crt,.pem,.cer"/>
            <Upload name="key" label="私钥 (.key / .pem)" accept=".key,.pem"/>
            {tunnelField}
          </ActionDialog>
          {providers.length ? <ActionDialog title="申请证书" submit="申请并自动续期" className="primary" trigger={<><Plus size={16}/>申请</>}
            description="通过 Let's Encrypt 验证 DNS，签发后覆盖同名证书并重启运行中的启动器" onSubmit={handleIssue}>
            {domainField}
            <Choice label="DNS 服务商" name="provider" items={choices} initial={providers[0].id} />
            {tunnelField}
            <label className="flex items-center gap-2 text-sm"><Checkbox name="agree" required><CheckboxIndicator/></Checkbox>
              同意 <a href="https://letsencrypt.org/repository/" target="_blank" rel="noreferrer">Let's Encrypt 服务条款</a>
            </label>
          </ActionDialog> : <Button className="primary" onClick={() => {
            setTab("dns")
            dnsTab.current?.focus()
          }}><Plus size={15}/>配置签发服务商</Button>}
        </>}
      </PageHeader>
      <div className="view-bar"><TabsList className="subnav" aria-label="证书管理">
        <TabsTab value="local">本地证书<span>{certificates.length}</span></TabsTab>
        <TabsTab ref={dnsTab} value="dns">DNS 服务商<span>{providers.length}</span></TabsTab>
      </TabsList></div>
      <TabsPanel value="dns">
        {providers.map(provider => <ProviderRow key={provider.id} provider={provider}
          count={certificates.filter(cert => cert.provider === provider.name).length} onRun={onRun}/>)}
        {!providers.length && <EmptyState icon={Globe} title="暂无 DNS 服务商"><p>添加服务商后可申请证书并自动续期</p></EmptyState>}
      </TabsPanel>
      <TabsPanel value="local">
        <div className="cert-list">
          {regularRows.length ? regularRows : <EmptyState icon={ShieldCheck} title="暂无自定义证书"><p>可导入已有证书，或通过 DNS 验证签发</p></EmptyState>}
          {builtInRows.length > 0 && <Collapsible>
            <CollapsibleTrigger>内置证书 {builtInRows.length}</CollapsibleTrigger>
            <CollapsiblePanel>{builtInRows}</CollapsiblePanel>
          </Collapsible>}
        </div>
        <p className="path"><Folder size={15}/> /var/apps/{name}/etc/FrpcWorkingDirectory</p>
      </TabsPanel>
    </Tabs>
  )
}
