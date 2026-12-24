import type { ReactElement } from "react"
import { FileKey2, Trash2 } from "lucide-react"
import type { Certificate, Run, Tunnel } from "../api"
import { ActionDialog } from "../action-dialog"

interface Props {
  cert: Certificate // 本地证书及任务
  tunnels: Tunnel[] // 账户隧道
  tunnelField: ReactElement // 绑定隧道选择框
  onRun: Run // 管理操作
}

export function CertificateRow({ cert, tunnels, tunnelField, onRun }: Props) {
  const linked = tunnels.filter(t => t.https === cert.domain || (t.https === "auto" && t.remote === cert.domain))
  const days = Math.ceil((cert.expires * 1000 - Date.now()) / 86400000)

  return (
    <section className="cert">
      <span className="resource-icon cert-icon"><FileKey2 size={20}/></span>
      <div className="grow min-w-0">
        <strong>{cert.domain}</strong>
        <small>{[cert.issuer, cert.provider ? cert.provider + " 自动续期" : "本地", ...linked.map(t => t.name)].filter(Boolean).join("　·　")}</small>
        {cert.task && <small className="warn">{cert.task}</small>}
      </div>
      <div className="expiry">
        {cert.error ? <span className="warn">{cert.error}</span> : <>
          <span className={days <= 0 ? "failed" : days <= 14 ? "warn" : "online"}>{days <= 0 ? "已到期" : days + " 天后到期"}</span>
          <small>{new Date(cert.expires * 1000).toLocaleDateString("zh-CN")}</small>
        </>}
      </div>
      <div className="actions">
        {cert.provider && <ActionDialog className="link" trigger="关闭续期" title={"关闭自动续期 · " + cert.domain} description="移除此域名的续期任务，保留证书和 DNS 服务商"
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
  )
}
