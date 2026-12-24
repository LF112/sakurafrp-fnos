import { useState } from "react"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { FileKey2, Folder, Plus, Trash2, Upload as UploadIcon } from "lucide-react"
import type { Certificate, Run, Tunnel } from "./api"
import { ActionDialog } from "./action-dialog"
import { Choice } from "./choice"
import { Secret } from "./secret"
import { Upload } from "./upload"

interface Props {
  certificates: Certificate[] // 本地证书及任务
  tunnels: Tunnel[] // 账户隧道
  onRun: Run // 管理操作
}

export function Certificates({ certificates, tunnels, onRun }: Props) {
  const [provider, setProvider] = useState("Cloudflare")
  const targets: Record<string, string> = { "0": "仅本地，不修改云端" }
  for (const tunnel of tunnels) {
    if (["https", "tcp"].includes(tunnel.type)) {
      targets[tunnel.id] = tunnel.name + " · " + tunnel.remote + " (#" + tunnel.id + ")"
    }
  }
  const tunnelField = <Choice label="绑定隧道" name="tunnel" items={targets} initial="0" />
  const domainField = <Field name="domain"><FieldLabel>域名</FieldLabel><Input required placeholder="nas.example.com" /></Field>

  /**
   * 签发成功后由后台安排续期
   * @param data DNS 验证参数
   */
  async function handleIssue(data: FormData) {
    await onRun("acme", {
      domain: data.get("domain"), email: data.get("email"), provider: data.get("provider"),
      access: data.get("access") ?? "", secret: data.get("secret"),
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
    <>
      <div className="toolbar">
        <h2>本地证书 <span>{certificates.length}</span></h2>
        <div className="actions">
          <ActionDialog title="导入证书" submit="导入" trigger={<><UploadIcon size={15}/>导入</>}
            description="覆盖同名证书并重启运行中的启动器，选择隧道将更新其 auto_https" onSubmit={handleImport}>
            {domainField}
            <Upload name="cert" label="证书链 (.crt / .pem)" accept=".crt,.pem,.cer"/>
            <Upload name="key" label="私钥 (.key / .pem)" accept=".key,.pem"/>
            {tunnelField}
          </ActionDialog>
          <ActionDialog title="申请证书" submit="申请并自动续期" className="primary" trigger={<><Plus size={16}/>申请</>}
            description="通过 Let's Encrypt 验证 DNS，签发后覆盖同名证书并重启运行中的启动器" onSubmit={handleIssue}>
            {domainField}
            <Field name="email"><FieldLabel>通知邮箱</FieldLabel><Input type="email" required placeholder="{{EMAIL_bubnppyr}}" /></Field>
            <Choice label="DNS 服务商" name="provider" items={{ Cloudflare: "Cloudflare", "阿里云": "阿里云 DNS", "腾讯云": "腾讯云 DNSPod" }} initial={provider} onChange={setProvider} />
            {provider !== "Cloudflare" && <Field name="access"><FieldLabel>{provider === "阿里云" ? "AccessKey ID" : "SecretId"}</FieldLabel><Input data-agent-secret required /></Field>}
            <Secret name="secret" label={provider === "Cloudflare" ? "API Token" : provider === "阿里云" ? "AccessKey Secret" : "SecretKey"}/>
            {tunnelField}
            <label className="flex items-center gap-2 text-sm"><Checkbox name="agree" required><CheckboxIndicator/></Checkbox>
              同意 <a href="https://letsencrypt.org/repository/" target="_blank" rel="noreferrer">Let's Encrypt 服务条款</a>
            </label>
          </ActionDialog>
        </div>
      </div>
      <div className="cert-list">
        {certificates.map(cert => {
          const linked = tunnels.filter(t => t.https === cert.domain || (t.https === "auto" && t.remote === cert.domain))
          const days = Math.ceil((cert.expires * 1000 - Date.now()) / 86400000)
          return <section className="cert" key={cert.domain}>
            <FileKey2 className="cert-icon" size={21} />
            <div className="grow min-w-0">
              <strong>{cert.domain}</strong>
              <small>{[cert.issuer, cert.provider ? cert.provider + " 自动续期" : "本地", ...linked.map(t => t.name)].filter(Boolean).join("　·　")}</small>
              {cert.task && <small className="warn">{cert.task}</small>}
            </div>
            <div className="expiry">
              {cert.error ? <span className="warn">{cert.error}</span> : <>
                <span className={days <= 14 ? "warn" : "online"}>{days} 天后到期</span>
                <small>{new Date(cert.expires * 1000).toLocaleDateString("zh-CN")}</small>
              </>}
            </div>
            <div className="actions">
              {cert.provider && <ActionDialog className="link" trigger="关闭续期" title={"关闭自动续期 · " + cert.domain} description="保留已签发证书，移除此域名的 DNS 凭据"
                submit="关闭续期" onSubmit={() => onRun("certificate", { action: "disable", domain: cert.domain }, "已关闭自动续期")} />}
              {!cert.error && <ActionDialog className="link" trigger="应用" title={"应用证书 · " + cert.domain} submit="应用"
                description="选择隧道将修改云端 auto_https，应用后会重启运行中的启动器"
                onSubmit={data => onRun("certificate", { action: "apply", domain: cert.domain, tunnel: Number(data.get("tunnel")) }, "证书已应用")}>
                {tunnelField}
              </ActionDialog>}
              <ActionDialog className="icon-button" trigger={<Trash2 size={16}/>} title={"删除证书 · " + cert.domain}
                description="将删除证书、私钥和续期任务，正在使用此证书的隧道可能无法提供 HTTPS" submit="删除"
                onSubmit={() => onRun("certificate", { action: "delete", domain: cert.domain }, "已删除证书")} />
            </div>
          </section>
        })}
        {!certificates.length && <p className="empty">暂无证书</p>}
      </div>
      <p className="path"><Folder size={15}/> /var/apps/sakurafrp/etc/FrpcWorkingDirectory</p>
    </>
  )
}
