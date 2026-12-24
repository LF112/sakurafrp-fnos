# SakuraFrp for fnOS

用于 x86_64 飞牛 NAS 的原生 FPK，最低系统版本为 fnOS 1.2.0401。管理器随应用启动，使用独立的应用用户运行官方 Linux 启动器及 frpc，无需 Docker。

## 安装与首次使用

从 [GitHub Releases](https://github.com/LF112/sakurafrp-fnos/releases) 下载同一版本的 `sakurafrp.fpk` 和 `sakurafrp.fpk.sha256`，放到 NAS 上。使用管理员权限在安装包所在目录执行以下命令。本地构建时可跳过第一行。

```sh
sha256sum -c sakurafrp.fpk.sha256
appcenter-cli install-fpk ./sakurafrp.fpk
appcenter-cli start sakurafrp
appcenter-cli status sakurafrp
appcenter-cli list
```

未签名的预发布包仅供调试。已安装的应用可能被 `install-fpk` 跳过，升级前先下载加密备份，升级后通过 `appcenter-cli list` 核对版本。

1. 使用飞牛管理员账号从桌面打开应用，在「设置」保存 SakuraFrp 访问密钥。
2. 在「隧道」选择需要本机自启的隧道并启动服务。账户在线状态包含其他设备运行的隧道，关闭本机自启会保留云端隧道。
3. 在「节点」查看节点状态和负载，在「日志」查看最近的启动器日志。

修改启动器配置、自启列表、应用证书和恢复备份会重启运行中的启动器。通过同一隧道远程管理 NAS 时，连接会中断，部分访问规则还需要重新授权 IP。升级前请准备可用的备用连接。

## 隧道

「编辑」可修改云端备注、本地地址、端口和额外参数。WOL 隧道没有本地转发地址。名称、协议和公网端口或域名由平台管理。保存只提交改动的字段，不会重启整个启动器。在线隧道的转发配置如未生效，请重连该隧道。

额外参数按每行一项填写，例如 `bandwidth_limit = 2MB`。可编辑项包括自动 HTTPS、带宽限制、IP 黑白名单、认证模式和有效期等，具体取值见 [frpc 参数手册](https://doc.natfrp.com/frpc/manual.html)。删除一行会移除对应参数。密码、TOTP 种子、自定义请求头等隐藏参数会保留在服务端。

「迁移」可将隧道移至其他节点。确认前请核对目标节点并准备备用连接，迁移可能改变公网入口。节点资格和协议支持由 SakuraFrp 校验。已锁定的操作需先在平台解除锁定。

## 证书

「本地证书」总数包含 SakuraFrp 自带的 `dx.frp-leg.com`、`dx.frp-pen.com` 和 `dx.frp-ski.com`。这些证书默认收起，点击列表末尾的「内置证书」即可查看和管理。

### DNS 验证和自动续期

1. 打开「证书」→「DNS 服务商」→「添加」，为账户取名并填写凭据。可以为同一家服务商添加多个账户。
2. 点击「测试」检查能否读取域名列表。测试不会写入记录，签发时还需要目标域名的 TXT 记录读写权限。
3. 保存后切换到「本地证书」→「申请」，输入具体域名并选择已保存的账户。按需选择隧道，阅读并同意 Let's Encrypt 服务条款后提交。无需填写邮箱。

| 服务商 | 凭据 | 只读测试 |
| --- | --- | --- |
| Cloudflare | API Token | 查询区域列表 |
| 阿里云 DNS | AccessKey ID、AccessKey Secret | DescribeDomains |
| 腾讯云 DNSPod · API 3.0 | SecretId、SecretKey | DescribeDomainList |
| DNSPod Token | Token ID、Token | Domain.List |

腾讯云推荐使用 API 3.0，在「访问管理」→「API 密钥管理」获取成对的 SecretId 和 SecretKey。数字 AppID 不能代替 SecretId。

如果使用 [DNSPod Token](https://docs.dnspod.cn/account/dnspod-token/)，选择「DNSPod Token」，将数字 ID 和 Token 分别填入两个输入框。传统接口仅支持主账号。已添加的腾讯云服务商可直接在「编辑」中切换类型，重新填写两项凭据后测试并保存，原续期任务继续关联该服务商。

管理器通过 DNS-01 验证申请证书。剩余有效期进入最后三分之一后自动续期，两次尝试至少间隔 12 小时。申请进度和错误显示在证书列表中。

编辑服务商时，凭据留空会保留原值，更新后的凭据用于后续续期。使用中的服务商需要先关闭关联域名的自动续期才能删除。旧版任务中的相同凭据会合并为一个服务商。

### 导入和手动放置

在「本地证书」点击「导入」，上传 PEM 证书链和匹配的私钥。也可以将文件放在 `/var/apps/sakurafrp/etc/FrpcWorkingDirectory/`，以实际访问的域名命名。

```text
nas.example.com.crt
nas.example.com.key
```

确保应用用户 `sakurafrp` 能读取这两个文件，私钥建议只允许属主读写。刷新后可以检查配对、域名和有效期。通配符证书也按具体访问域名命名。手动添加或迁移的证书不会自动创建续期任务。

「应用」可使启动器重新加载证书。选择 TCP 或 HTTPS 隧道后，管理器会更新该隧道的 `auto_https`，私钥保留在 NAS 上。选择「仅本地」会保留云端设置。

## 备份与恢复

在「设置」使用至少 8 个字符的密码下载 age 加密备份，单独保管密码。备份包含启动器配置、官方 Web UI 证书、域名证书和私钥、ACME 账户密钥、DNS 服务商及续期任务。日志和进程锁文件不在备份范围内。

恢复会覆盖配置、服务商、续期任务和同名证书，保留其他本地证书。管理器会先校验密码、文件路径和证书配对，再停止运行中的启动器并写入文件。

## 开发与构建

准备 Bun、Go 1.27.4、fnpack、Bash、curl、shasum、tar 和 zstd，确保在 PATH 中可用。

```sh
bun install --frozen-lockfile
go test ./server
go vet ./server
bun run pack
```

`bun run pack` 执行 TypeScript 检查和 Rsbuild 构建，交叉编译 Linux amd64 后端，下载并校验官方启动器 3.1.9，最后通过 `fnpack build --nosign` 在仓库根目录生成 `sakurafrp.fpk`。

每次推送到 `main` 时，[GitHub Actions](.github/workflows/release.yml) 会检查并构建本次推送的最新提交。构建成功后，工作流使用仓库自带的 `GITHUB_TOKEN` 将安装包和 SHA-256 校验文件发布到 Releases。标签格式为 `v<应用版本>-main.<运行编号>`，重跑已发布的任务会保留原产物。运行编号只区分构建，应用版本由 `fpk/manifest` 和 `package.json` 共同指定。

未配置签名时，工作流将调试包标记为预发布。正式发布可在仓库 Actions Secrets 中分别配置 `FNPACK_CERT` 和 `FNPACK_KEY`，内容为飞牛开发者证书和配套私钥的完整 PEM 文本。签名失败会停止发布。请勿把签名材料放入仓库。

| 路径 | 职责 |
| --- | --- |
| `fpk/` | 应用清单、权限、生命周期脚本和桌面入口 |
| `scripts/package.sh` | 组装、依赖校验和打包 |
| `server/` | Go 管理服务、进程托管、SakuraFrp API、证书和备份 |
| `src/` | React 19、Rsbuild、Tailwind CSS、ui-sdk 和飞牛微应用 SDK |

飞牛统一网关将 `/app/sakurafrp` 转发至应用的 Unix Socket `app.sock`。管理器只接受飞牛管理员请求。飞牛 Web 桌面使用 `getPlatformConfig()` 初始化主题并订阅 `os/theme`，移动端 WebView 读取初始主题，独立浏览器沿用系统配色。

## 官方文档

- [飞牛应用开放平台](https://developer.fnnas.com/llms.txt)
- [飞牛应用中心命令行工具](https://developer.fnnas.com/docs/cli/appcentercli/index.md)
- [SakuraFrp 飞牛指南](https://doc.natfrp.com/app/fnos.html)
- [frpc 基本使用指南](https://doc.natfrp.com/frpc/usage.html)
