<h1 align="center">
  <img src="./src/sakura.svg" width="112" alt="SakuraFrp">
  <br>
  SakuraFrp for fnOS
</h1>

<p align="center">
  适用于飞牛 fnOS 的第三方 <a href="https://www.natfrp.com/">SakuraFrp</a> 内网穿透客户端
</p>

<p align="center">
  <a href="https://github.com/LF112/sakurafrp-fnos/releases"><img src="https://img.shields.io/badge/GitHub-Releases-e94279?logo=github" alt="GitHub Releases"></a>
  <a href="./fpk/manifest"><img src="https://img.shields.io/badge/fnOS-1.2.0401%2B-1677ff" alt="fnOS 1.2.0401 及以上"></a>
  <img src="https://img.shields.io/badge/FPK-x86__64-0d9488" alt="x86_64 架构的 FPK 安装包">
</p>

<p align="center">
  <a href="#install">下载与安装</a> ·
  <a href="#quick-start">快速上手</a> ·
  <a href="#guide">使用指南</a> ·
  <a href="#build">从源码构建</a>
</p>

## 特性

- 📦 原生 FPK，内置 SakuraFrp 官方 Linux 启动器和 frpc，无需 Docker
- 🎛️ 单独启停本机隧道，查看转发地址、连接数和流量，搜索与暂停日志
- 🚇 创建、编辑、迁移和删除云端隧道，管理操作锁与本机自启
- 🔑 配置远程控制 V2，按需查看已保存的远程控制密码和官方 Web UI 密码
- 📊 按名称、编号或域名搜索节点，查看带宽、负载和在线状态
- 🔐 导入 HTTPS 证书，或通过 DNS 验证申请 Let's Encrypt 证书并自动续期
- 🗄️ 使用 age 加密备份启动器配置、证书、DNS 凭据和续期任务
- 🌓 适配桌面和移动端，提供浅色与深色主题

## 预览

截图取自 1.5.1 版，隧道、节点和证书均使用示例数据。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./snapshots/overview-dark.png">
  <img src="./snapshots/overview-light.png" width="100%" alt="运行概览，两条隧道共有 8 个连接，下方列出各自的公网入口和本地服务地址">
</picture>

<details>
<summary>查看本机隧道列表</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./snapshots/tunnels-dark.png">
  <img src="./snapshots/tunnels-light.png" width="100%" alt="本机控制，四条隧道各有启停按钮，运行中的隧道显示连接数和上下行流量">
</picture>

示例中的 `fnos` 和 `photos` 正在本机运行，`git` 和 `notes` 已停止。

</details>

<details>
<summary>查看移动端的节点和证书管理界面</summary>

<p align="center">
  <img src="./snapshots/nodes-light.png" width="48%" alt="移动端节点列表，显示带宽、负载及在线、满载和离线状态">
  <img src="./snapshots/certificates-dark.png" width="48%" alt="移动端本地证书列表，显示到期天数、绑定的隧道和自动续期状态">
</p>

</details>

<a name="install"></a>

## 下载与安装

适用于运行 **fnOS 1.2.0401 及以上版本** 的 **x86_64** 设备。请使用飞牛管理员账号安装和打开应用。

1. 从 [GitHub Releases](https://github.com/LF112/sakurafrp-fnos/releases) 下载同一版本的 `sakurafrp.fpk` 和 `sakurafrp.fpk.sha256`。若暂无发布包，可[从源码构建](#build)后跳到第 3 步。
2. 将两个文件放在同一目录，运行 `sha256sum -c sakurafrp.fpk.sha256`，确认校验通过。
3. 打开飞牛「应用中心」→「手动安装」，选择 `sakurafrp.fpk`，安装完成后启动应用。

> [!NOTE]
> 未签名的预发布包和本地构建包仅供调试。升级前，请在「设置」→「备份与恢复」下载加密备份，并准备备用连接。

<details>
<summary>使用 appcenter-cli 安装和检查版本</summary>

将安装包放到 NAS 上，使用管理员权限在安装包所在目录运行以下命令。

```sh
appcenter-cli install-fpk ./sakurafrp.fpk
appcenter-cli start sakurafrp
appcenter-cli status sakurafrp
appcenter-cli list
```

`install-fpk` 可能跳过已安装的应用。升级后请通过 `appcenter-cli list` 核对安装版本。更多命令见 [appcenter-cli 文档](https://developer.fnnas.com/docs/cli/appcentercli/)。

</details>

<a name="quick-start"></a>

## 快速上手

1. 登录 [SakuraFrp 管理面板](https://www.natfrp.com/user/)，复制访问密钥。
2. 从飞牛桌面打开 **SakuraFrp**，在「概览」点击「配置访问密钥」，填入访问密钥并点击「保存设置」。
3. 首次保存后会进入「账户隧道」，选择已有隧道，或点击「创建隧道」填写名称、协议、节点和转发信息。远程访问飞牛桌面时，可参考[官方指南中的端口设置](https://doc.natfrp.com/app/fnos.html#create-tunnel)。
4. 在「账户隧道」打开需要的「本机自启」。如果启动器已停止，点击「前往概览启动」，再点击「启动启动器」。启动器运行后，可在「本机控制」单独启停隧道。
5. 等待启动器显示「运行中」，通过隧道的公网地址访问本地服务。连接失败时，在「日志」查看启动器输出，在「节点」检查节点状态。

「在线」包含其他设备运行的隧道。「本机自启」只影响这台 NAS，关闭后仍会保留云端隧道。更换访问密钥后，需要重新选择自启隧道。

> [!WARNING]
> 如果你正通过隧道远程管理 NAS，请先准备备用连接。停止当前隧道会断开连接。更换访问密钥、应用证书、恢复备份都会重启运行中的启动器，导致本机隧道短暂断开。部分访问规则还需重新授权 IP。

<a name="guide"></a>

## 使用指南

<details>
<summary><b>本机控制与日志</b></summary>

在「隧道」→「本机控制」查看启动器报告的实际运行状态。「本机控制」和「账户隧道」共用搜索框，可按名称、编号、协议、备注或地址搜索，也可直接粘贴 `#10001` 或 `127.0.0.1:5666`。列表上方的统计随搜索结果更新。概览汇总本机运行中隧道的连接数和收发流量，缺少统计时显示「—」。

点击某一行的「启动」或「停止」会同步更新该隧道的本机自启，不会重启其他隧道。「概览」里的「重启启动器」和「停止启动器」会影响所有本机隧道。在其他设备上修改账户隧道后，点击「同步隧道」可让本机重新读取列表。

运行中的隧道会显示当前连接数和累计上传、下载量。统计来自本机 frpc，关闭统计或还未收到数据时显示「暂无统计」。

在「日志」搜索名称、编号或关键字，暂停更新可固定当前内容，关闭自动换行可横向滚动。日志级别、强制 TLS 和连接优化策略可在「设置」中修改，无需重启启动器。

</details>

<details>
<summary><b>设置和查看远程控制密码</b></summary>

1. 启动启动器，打开「设置」→「远程控制」→「远程控制设置」，输入至少 8 个字符的密码，按需开启「启用远程控制」。
2. 若希望以后在飞牛中查看密码，勾选「保存密码供管理员查看」并保存。前往 [SakuraFrp 远程控制](https://www.natfrp.com/remote/v2)，选择设备并输入该密码。
3. 在「设置」→「远程控制」点击密码旁的「查看」。密码在 30 秒后或离开页面时隐藏。官方 Web UI 使用独立的访问密码。

[官方启动器](https://doc.natfrp.com/launcher/remote-v2.html)仅保存由远程控制密码派生的密钥，无法从旧配置显示原密码。已有密钥时留空可保留原值，重新设置密码会断开已有的远程控制会话。

> [!IMPORTANT]
> 勾选保存后，应用会在本机私有目录保留一份明文密码，仅允许文件属主读写，不随加密备份导出。取消勾选并保存即可删除这份副本，已设置的远程控制密码仍然有效。

</details>

<details>
<summary><b>创建隧道</b></summary>

在「隧道」点击「创建隧道」。选好协议后，按名称、编号或域名搜索节点。切换协议后需要重新选择节点。公开游戏服务器请使用 SakuraFrp 指定的专用节点。

| 协议 | 创建时填写 |
| --- | --- |
| TCP、UDP | 本地地址和端口，公网端口留空时由平台分配 |
| HTTP、HTTPS | 本地地址和端口，最多 3 个绑定域名，用英文逗号分隔。还需按[官方指南](https://doc.natfrp.com/app/http.html)配置域名解析 |
| ETCP、EUDP | 本地地址和端口，使用[端口导出](https://doc.natfrp.com/frpc/export-port.html) |
| WOL | 无需填写本地转发地址或端口 |

创建成功后，隧道会出现在账户列表中。需要在这台 NAS 上运行时，再打开「本机自启」。

</details>

<details>
<summary><b>编辑隧道与迁移节点</b></summary>

在「账户隧道」打开该行的「更多操作」，选择「编辑隧道」可修改云端备注、本地地址、端口和额外参数。WOL 隧道没有本地转发地址。编辑时无法更改名称、协议、公网端口或域名。

「额外参数」每行填写一项，例如 `bandwidth_limit = 2MB`。删除一行会移除该参数。密码、TOTP 种子、自定义请求头等隐藏参数会保留在服务端。可用参数见 [frpc 参数手册](https://doc.natfrp.com/frpc/manual.html)。

保存时只提交有改动的字段，不会重启整个启动器。在线隧道的转发配置如未生效，请重连该隧道。

在「更多操作」中选择「迁移节点」，再选择目标节点。**迁移可能改变公网入口**，请提前准备备用连接，完成后核对新的公网地址。SakuraFrp 会校验节点和协议是否可用。

</details>

<details>
<summary><b>管理操作锁与删除隧道</b></summary>

在「更多操作」中选择「操作锁」，可分别锁定编辑、迁移或删除。取消对应勾选并保存即可解锁。锁定状态在账户内生效。

如果只想让这台 NAS 停止运行某条隧道，关闭「本机自启」即可。在「更多操作」中点击「删除隧道」并确认「永久删除」会从账户移除隧道，影响所有设备，同时移出本机自启列表。

如果删除后提示节点未能断开现有连接，请检查仍在运行该隧道的客户端。

</details>

<details>
<summary><b>申请 Let's Encrypt 证书并自动续期</b></summary>

1. 打开「证书」→「DNS 服务商」→「添加」，为账户命名，选择服务商并填写下表中的凭据。同一家服务商可以添加多个账户。
2. 点击「测试」，通过后保存。测试只读取域名列表，签发和续期还需要目标域名的 TXT 记录读写权限。
3. 打开「本地证书」→「申请」，输入具体域名，选择 DNS 账户，按需绑定隧道。
4. 阅读并同意 Let's Encrypt 服务条款，点击「申请并自动续期」。无需填写邮箱，可在证书列表查看申请进度和错误信息。

| DNS 服务商 | 所需凭据 | 只读测试 |
| --- | --- | --- |
| Cloudflare | API Token | 查询区域列表 |
| 阿里云 DNS | AccessKey ID、AccessKey Secret | `DescribeDomains` |
| 腾讯云 DNSPod · API 3.0 | SecretId、SecretKey | `DescribeDomainList` |
| [DNSPod Token](https://docs.dnspod.cn/account/dnspod-token/) | Token ID、Token | `Domain.List` |

腾讯云用户可在「访问管理」→「API 密钥管理」获取 SecretId 和 SecretKey，AppID 不能代替 SecretId。传统 DNSPod Token 仅适用于主账号，数字 ID 和 Token 需分开填写。

管理器通过 DNS-01 验证域名，在证书有效期进入最后三分之一时自动续期，两次尝试至少间隔 12 小时。

编辑服务商时，凭据留空会保留原值。切换腾讯云认证方式时需重新填写两项凭据，已有续期任务会继续使用该服务商。旧版任务中的相同凭据会合并为一个服务商。删除服务商前，先关闭关联域名的自动续期。

</details>

<details>
<summary><b>导入证书与绑定隧道</b></summary>

在「证书」→「本地证书」点击「导入」，上传 PEM 证书链和匹配的私钥。

也可以将文件放在 `/var/apps/sakurafrp/etc/FrpcWorkingDirectory/`。例如，访问域名为 `nas.example.com` 时，将证书链和私钥分别命名为 `nas.example.com.crt` 和 `nas.example.com.key`。

通配符证书也按具体访问域名命名。确保应用用户 `sakurafrp` 能读取两个文件，建议仅允许属主读写私钥。刷新列表即可检查证书配对、域名和有效期。手动导入或迁移的证书不会自动创建续期任务。

点击「应用」让启动器重新加载证书。绑定 TCP 或 HTTPS 隧道会更新云端的 `auto_https`，私钥保留在 NAS 上。选择「仅本地，不修改云端」可保留原有云端设置。

列表总数包含 SakuraFrp 自带的 `dx.frp-leg.com`、`dx.frp-pen.com` 和 `dx.frp-ski.com`。点击列表末尾的「内置证书」即可展开查看。

</details>

<details>
<summary><b>备份与恢复配置</b></summary>

在「设置」→「备份与恢复」→「备份」中设置至少 8 个字符的密码，下载 `.age` 文件并单独保管密码。备份包含启动器配置、官方 Web UI 证书、域名证书和私钥、ACME 账户密钥、DNS 服务商凭据及续期任务，不含日志和进程锁文件。

在「设置」→「备份与恢复」→「恢复」中选择 `.age` 文件并输入密码。管理器会先校验密码、文件路径和证书配对，再停止运行中的启动器并写入文件。**恢复会覆盖现有配置、DNS 服务商、续期任务和同名证书**，其他本地证书会保留。

</details>

<a name="build"></a>

## 从源码构建

准备 [Bun](https://bun.sh/)、[Go 1.27.4](https://go.dev/dl/)、[fnpack](https://developer.fnnas.com/docs/cli/fnpack/)、Bash、curl、shasum、tar 和 zstd，确保它们都在 `PATH` 中。

```sh
git clone https://github.com/LF112/sakurafrp-fnos.git
cd sakurafrp-fnos
bun install --frozen-lockfile
go test ./server
go vet ./server
bun run pack
```

[打包脚本](./scripts/package.sh)会检查 TypeScript 类型、构建前端、交叉编译 Linux amd64 后端，并下载和校验官方启动器 3.1.9 及配套 frpc。完成后，仓库根目录会生成未签名的 `sakurafrp.fpk`。

<details>
<summary>项目结构与自动发布</summary>

| 路径 | 职责 |
| --- | --- |
| [fpk/](./fpk/) | 应用清单、权限、生命周期脚本和桌面入口 |
| [server/](./server/) | Go 管理服务、进程托管、SakuraFrp API、证书和备份 |
| [src/](./src/) | React 19、SWR、Rsbuild、Tailwind CSS、ui-sdk 和飞牛微应用 SDK |

飞牛统一网关将 `/app/sakurafrp` 转发至应用的 Unix Socket `app.sock`。管理器仅接受飞牛管理员请求，并以独立应用用户运行启动器和 frpc。

管理器通过私有 Unix Socket 订阅启动器的隧道与流量数据，无需开启官方 Web UI。前端通过 SWR 管理请求与缓存。页面可见且启动器运行时，概览和隧道页每 3 秒刷新本机状态，其他情况每 8 秒刷新。配置访问密钥后每 60 秒同步账户隧道和节点。管理操作完成后会主动刷新相关数据。

飞牛 Web 桌面通过 `getPlatformConfig()` 初始化主题并订阅 `os/theme`。移动端 WebView 读取初始主题，独立浏览器跟随系统配色。

推送到 `main` 后，[GitHub Actions](./.github/workflows/release.yml) 会检查并构建最新提交，将 FPK 和 SHA-256 校验文件发布到 GitHub Releases。标签格式为 `v<应用版本>-main.<运行编号>`。应用版本由 `fpk/manifest` 和 `package.json` 共同指定，重跑已发布的任务会保留原产物。

正式发布时，在仓库 Actions Secrets 中将飞牛开发者证书和配套私钥的完整 PEM 文本分别保存为 `FNPACK_CERT` 和 `FNPACK_KEY`。两者均未配置时，工作流将未签名包标记为预发布。签名失败会停止发布。请勿将签名材料提交到仓库。

</details>

## 致谢

- [SakuraFrp](https://www.natfrp.com/) 提供内网穿透服务、[Linux 启动器](https://doc.natfrp.com/launcher/usage.html)和 [frpc](https://doc.natfrp.com/frpc/usage.html)
- [飞牛应用开放平台](https://developer.fnnas.com/) 提供应用打包工具、统一网关和微应用 SDK
- [lego](https://github.com/go-acme/lego) 提供 ACME 客户端和 DNS 验证功能
- [age](https://github.com/FiloSottile/age) 用于加密配置备份
