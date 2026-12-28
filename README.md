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
- 🎛️ 查看账户用量和本机流量，星标常用隧道，单独启停或重启隧道，复制公网地址
- 🚇 批量创建 TCP 和 UDP 隧道，管理自启、访问控制、自动 HTTPS、节点迁移和操作锁
- 📊 按地区、线路、状态和协议能力筛选节点，优先查看低负载节点
- 📜 从隧道进入日志，按关键字和级别筛选，暂停查看或下载结果
- 🔑 配置远程控制 V2 和操作权限，按需查看已保存的远程控制密码和官方 Web UI 密码
- ⚙️ 调整代理和更新设置，检查启动器与 frpc 版本，在浏览器中保存操作偏好
- 🔐 导入 HTTPS 证书，或通过 DNS 验证申请 Let's Encrypt 证书并自动续期
- 🗄️ 使用 age 加密备份启动器配置、证书、DNS 凭据和续期任务
- 🌓 适配桌面和移动端，提供浅色与深色主题

## 预览

截图取自 1.6.0 版，账户、隧道、节点、日志和证书均使用示例数据。

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./snapshots/overview-dark.png">
  <img src="./snapshots/overview-light.png" width="100%" alt="运行概览，两条隧道共有 8 个连接，下方列出账户用量、各隧道的公网入口和本地服务">
</picture>

<details>
<summary>查看本机隧道列表</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./snapshots/tunnels-dark.png">
  <img src="./snapshots/tunnels-light.png" width="100%" alt="本机控制，五条隧道各有日志入口和启停按钮，两条星标隧道显示连接数和上下行流量">
</picture>

示例中的 `home_nas` 和 `photo_backup` 正在转发。`media` 绑定了两个域名，点击复制可同时获取两个链接。

</details>

<details>
<summary>查看启动器日志</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./snapshots/logs-dark.png">
  <img src="./snapshots/logs-light.png" width="100%" alt="日志按时间倒序排列，警告以琥珀色标出，可暂停、筛选和下载">
</picture>

</details>

<details>
<summary>查看移动端的节点、证书和操作偏好</summary>

<p align="center">
  <img src="./snapshots/nodes-light.png" width="32%" alt="移动端节点列表，显示使用权限、节点能力和负载">
  <img src="./snapshots/certificates-dark.png" width="32%" alt="移动端本地证书列表，显示到期天数、绑定的隧道和自动续期状态">
  <img src="./snapshots/about-light.png" width="32%" alt="移动端操作偏好、应用版本和官方版本检查结果">
</p>

</details>

<a name="install"></a>

## 下载与安装

适用于运行 **fnOS 1.2.0401 及以上版本** 的 **x86_64** 设备。请使用飞牛管理员账号安装和打开应用。

1. 从 [GitHub Releases](https://github.com/LF112/sakurafrp-fnos/releases) 下载同一版本的 `dev.futi.sakurafrp.fpk` 和 `dev.futi.sakurafrp.fpk.sha256`。若暂无发布包，可[从源码构建](#build)。
2. 将两个文件放在同一目录，运行 `sha256sum -c dev.futi.sakurafrp.fpk.sha256`，确认校验通过。
3. 打开飞牛「应用中心」→「手动安装」，选择 `dev.futi.sakurafrp.fpk`，安装完成后启动应用。

> [!NOTE]
> 未签名包仅供调试。升级前，请在「设置」→「备份与恢复」下载加密备份，并准备备用连接。

### 从旧包名迁移

自 1.7.0 起，应用包名改为 `dev.futi.sakurafrp`，显示名仍为 SakuraFrp。飞牛会保留旧应用 `sakurafrp`，两者的配置目录相互独立。

1. 在旧版下载 `.age` 加密备份，保管好备份密码。备份不含日志和供管理员查看的远程控制密码明文副本。
2. 通过局域网或备用连接操作。在应用中心停止旧应用，再安装并打开新版，避免两个启动器同时连接同一批隧道。
3. 在新版「设置」→「备份与恢复」恢复备份，到「概览」启动启动器，检查自启清单、隧道连通性和证书。
4. 确认新版工作正常后，再按包名核对并卸载旧版。需要重新启用密码查看时，在「远程控制设置」输入密码并勾选「保存密码供管理员查看」。

<details>
<summary>使用 appcenter-cli 安装和检查版本</summary>

将安装包放到 NAS 上，使用管理员权限在安装包所在目录运行以下命令。

```sh
appcenter-cli install-fpk ./dev.futi.sakurafrp.fpk
appcenter-cli start dev.futi.sakurafrp
appcenter-cli status dev.futi.sakurafrp
appcenter-cli list
```

以上命令适用于首次安装。**同包名升级时请保留原应用**，在飞牛「应用中心」→「手动安装」选择新版 FPK，按提示更新。若 `install-fpk` 提示 `Application [dev.futi.sakurafrp] is installed.`，应用可能仍是旧版。

更新后用 `appcenter-cli list` 核对版本和运行状态，再到「概览」确认原有隧道已恢复转发。更多命令见 [appcenter-cli 文档](https://developer.fnnas.com/docs/cli/appcentercli/)。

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
> 如果你正通过隧道远程管理 NAS，请先准备备用连接。停止当前隧道会断开连接。更换访问密钥、修改远程操作权限、应用证书或恢复备份都会重启运行中的启动器，导致本机隧道短暂断开。部分访问规则还需重新授权 IP。

<a name="guide"></a>

## 使用指南

<details>
<summary><b>查看账户用量与管理本机隧道</b></summary>

「概览」上方汇总本机运行中隧道的连接数和累计上传、下载量。下方显示整个账户的隧道配额、带宽上限、今日已用和剩余流量。点击公网入口旁的复制按钮，可获取完整网址或主机名与端口。多个网址每行一个。

在「隧道」→「本机控制」查看启动器报告的实际运行状态。「本机控制」和「账户隧道」共用搜索框，可按名称、编号、节点、协议、备注或地址搜索，也可直接粘贴 `#10001` 或 `127.0.0.1:5666`。列表上方的统计随筛选结果更新。

点击名称旁的星标，在「排序」中开启「星标置顶」，或在「筛选」中选择「仅看星标」。列表可按运行状态、名称、编号、节点或类型排序，还能按协议和运行状态筛选。

点击某一行的「启动」或「停止」会同步更新该隧道的本机自启。在其他设备上修改账户隧道后，点击「同步隧道」可让本机重新读取列表。

已启用且处于「运行中」或「启动失败」的隧道可单独「重启」。确认名称和编号后，管理器会等待该隧道停止再启动。经过这条隧道的连接会短暂中断，其他隧道不受影响。若启动失败，请检查日志和本机自启设置。「概览」里的「重启启动器」和「停止启动器」会影响所有本机隧道。

运行中的隧道会显示当前连接数和累计上传、下载量。统计来自本机 frpc，关闭统计或还未收到数据时显示「暂无统计」。

</details>

<details>
<summary><b>排查连接问题与下载日志</b></summary>

从「本机控制」点击某条隧道的日志图标，会自动按隧道名称搜索。需要查看启动器的连接过程时，清空搜索框，再按日志级别或关键字筛选。

「日志」最多显示最近 120 行。「暂停更新」可固定当前内容，关闭自动换行可横向滚动。「清屏」只隐藏已显示的内容，点「恢复显示」可重新查看近期记录。「下载」将当前筛选结果按时间从早到晚保存为 `.log` 文件。

</details>

<details>
<summary><b>筛选穿透节点</b></summary>

在「节点」按名称、编号、域名或线路搜索。点击「筛选」可组合等级、地区、线路、状态和节点能力。线路与状态支持多选。开启「低负载优先」后，优先显示负载较低的节点。

创建和迁移隧道时，只列出当前账户可用且支持所选协议的节点。选择公开游戏服务器或建站节点时，请核对节点能力与使用说明。地区和线路按平台标记及节点名称归类。

</details>

<details>
<summary><b>连接设置、版本检查与浏览器偏好</b></summary>

在「设置」→「连接设置」调整日志级别、强制 TLS、连接优化策略、是否绕过系统代理以及是否让启动器自动下载更新。启动器已使用自定义代理时会保留原配置，无法在此切换系统代理。

在「偏好与关于」点击「检查官方版本」，将本机启动器与 frpc 的版本和官方版本逐项对照。检查本身不会安装更新。飞牛应用的版本和发布记录在同一页查看。

这里还能开启「优先显示隧道备注」「双击启动本机隧道」和「专业用户模式」。专业用户模式会默认展开创建和编辑表单的高级参数。操作偏好、星标、排序、日志换行和显示顺序只保存在当前浏览器，清除站点数据后会重置。

</details>

<details>
<summary><b>设置远程操作权限和查看密码</b></summary>

1. 启动启动器，打开「设置」→「远程控制」→「远程控制设置」，输入至少 8 个字符的密码，按需开启「启用远程控制」。
2. 若希望以后在飞牛中查看密码，勾选「保存密码供管理员查看」并保存。前往 [SakuraFrp 远程控制](https://www.natfrp.com/remote/v2)，选择设备并输入该密码。
3. 在「设置」→「远程控制」点击密码旁的「查看」。密码在 30 秒后或离开页面时隐藏。官方 Web UI 使用独立的访问密码。

「远程操作权限」可分别允许远程修改启动器配置和执行更新。修改权限会重启运行中的启动器。启动器已停止时，新权限在下次启动时生效。

[官方启动器](https://doc.natfrp.com/launcher/remote-v2.html)仅保存由远程控制密码派生的密钥，无法从旧配置显示原密码。已有密钥时留空可保留原值，重新设置密码会断开已有的远程控制会话。

> [!IMPORTANT]
> 勾选保存后，应用会在本机私有目录保留一份明文密码，仅允许文件属主读写，不随加密备份导出。取消勾选并保存即可删除这份副本，已设置的远程控制密码仍然有效。

</details>

<details>
<summary><b>创建隧道与批量映射端口</b></summary>

在「隧道」点击「创建隧道」。名称使用 3 至 20 位英文字母、数字或下划线。选好协议后搜索节点。切换协议后需要重新选择节点，并重新填写访问密码和高级参数。

| 协议 | 创建时填写 |
| --- | --- |
| TCP、UDP | 本地地址和端口，公网端口留空时由平台分配 |
| HTTP、HTTPS | 本地地址和端口，最多 3 个绑定域名，用英文逗号分隔。还需按[官方指南](https://doc.natfrp.com/app/http.html)配置域名解析 |
| ETCP、EUDP | 本地地址和端口，使用[端口导出](https://doc.natfrp.com/frpc/export-port.html) |
| WOL | 无需填写本地转发地址或端口 |

本地端口右侧的菜单可填入飞牛桌面、SSH、游戏等常用端口。TCP 或 UDP 已指定公网端口时，可用「填入公网端口」复制该值。由平台分配公网端口时，请直接填写本地服务实际监听的端口。

同时映射多个端口时，选择 TCP 并展开「批量创建」。主隧道名称最多 15 位，附加隧道会自动添加后缀。以公网端口 30000、本地端口 8000 为例，可按需勾选以下组合。

| 附加隧道 | 公网端口 | 默认本地端口 |
| --- | --- | --- |
| UDP 同端口 | 30000 | 8000 |
| TCP +1 | 30001 | 8001 |
| TCP +2 | 30002 | 8002 |
| UDP +2 | 30002 | 8002 |

每条附加隧道都可单独指定本地端口。点「核对并创建」检查清单，确认后按顺序提交。**遇到失败会停止创建，已成功的隧道仍占用配额**。根据结果中的编号、端口和失败原因，只补建未完成的隧道。Moonlight 串流请按 [Sakura Mux 指南](https://doc.natfrp.com/mux/moonlight.html)在[官方面板](https://www.natfrp.com/remote/v2)配置。

创建成功后，隧道会出现在账户列表中。需要在这台 NAS 上运行时，再打开「本机自启」。

</details>

<details>
<summary><b>编辑隧道与迁移节点</b></summary>

在「账户隧道」打开该行的「更多操作」，选择「编辑隧道」可修改云端备注、本地地址、端口和额外参数。WOL 隧道没有本地转发地址。编辑时无法更改名称、协议、公网端口或域名。

创建和编辑时，表单按协议显示以下选项。

- TCP、HTTPS 和 ETCP 可设置访问密码，WOL 可设置唤醒密码。可手动填写或点击「生成」。**保存前请记下密码**，已保存的密码不回显，留空保留原值，勾选清除并确认才能移除。
- 自动 HTTPS 支持选择证书域名、工作模式和证书加载策略。HTTPS 隧道还可设置从 HTTP 跳转的方式，支持 301 和 302。
- 展开「高级参数」可设置带宽限制。TCP、UDP、HTTP 和 HTTPS 支持 IP 白名单与黑名单，多个地址用英文逗号分隔。设置白名单后仅允许匹配的 IP，黑名单优先。

「额外参数」与上方选项同步，每行一项，例如 `bandwidth_limit = 2MB`。删除一行会移除该参数。原有的 TOTP 种子、自定义请求头等隐藏参数由服务端保留。参数含义见 [frpc 参数手册](https://doc.natfrp.com/frpc/manual.html)。

保存时只提交有改动的字段，不会重启整个启动器。在线隧道的转发配置如未生效，可在「本机控制」重启该隧道。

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

也可以将文件放在 `/var/apps/dev.futi.sakurafrp/etc/FrpcWorkingDirectory/`。例如，访问域名为 `nas.example.com` 时，将证书链和私钥分别命名为 `nas.example.com.crt` 和 `nas.example.com.key`。

通配符证书也按具体访问域名命名。确保应用用户 `dev.futi.sakurafrp` 能读取两个文件，建议仅允许属主读写私钥。刷新列表即可检查证书配对、域名和有效期。手动导入或迁移的证书不会自动创建续期任务。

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

[打包脚本](./scripts/package.sh)会检查 TypeScript 类型、构建前端、交叉编译 Linux amd64 后端，并下载和校验官方启动器 3.1.9 及配套 frpc。仓库根目录会生成 `dev.futi.sakurafrp.fpk` 和 `dev.futi.sakurafrp.fpk.sha256`。

直接运行 `bun run pack` 生成未签名调试包。签名构建时，将飞牛开发者证书和配套私钥保存在仓库外，传入两个文件的路径。

```sh
bun run pack --cert /path/to/developer.crt --key /path/to/developer.key
shasum -a 256 -c dev.futi.sakurafrp.fpk.sha256
```

<details>
<summary>项目结构与自动发布</summary>

| 路径 | 职责 |
| --- | --- |
| [fpk/](./fpk/) | 应用清单、权限、生命周期脚本和桌面入口 |
| [server/](./server/) | Go 管理服务、进程托管、SakuraFrp API、证书和备份 |
| [src/](./src/) | React 19、SWR、Rsbuild、Tailwind CSS、ui-sdk 和飞牛微应用 SDK |

飞牛统一网关将 `/app/dev-futi-sakurafrp` 转发至应用的 Unix Socket `app.sock`。公开路径使用连字符，安装目录仍保留包名中的点号。管理器仅接受飞牛管理员请求，并以独立应用用户运行启动器和 frpc。

管理器通过私有 Unix Socket 订阅启动器的隧道与流量数据，无需开启官方 Web UI。前端通过 SWR 管理请求与缓存。页面可见且启动器运行时，概览、隧道和日志页每 3 秒刷新本机状态，其他页面每 8 秒刷新。配置访问密钥后每 60 秒同步账户用量、隧道和节点。管理操作完成后会主动刷新相关数据。

飞牛 Web 桌面通过 `getPlatformConfig()` 初始化主题并订阅 `os/theme`。移动端 WebView 读取初始主题，独立浏览器跟随系统配色。

推送到 `main` 后，[GitHub Actions](./.github/workflows/release.yml) 会检查并构建最新提交，将 FPK 和 SHA-256 校验文件发布到 GitHub Releases。标签格式为 `v<应用版本>-main.<运行编号>`。应用版本由 `fpk/manifest` 和 `package.json` 共同指定，重跑已发布的任务会保留原产物。

正式发布时，在仓库 Actions Secrets 中将飞牛开发者证书和配套私钥的完整 PEM 文本分别保存为 `FNPACK_CERT` 和 `FNPACK_KEY`。两者均未配置时，工作流将未签名包标记为预发布。签名失败会停止发布。请勿将签名材料提交到仓库。

</details>

## 致谢

- [SakuraFrp](https://www.natfrp.com/) 提供内网穿透服务、[Linux 启动器](https://doc.natfrp.com/launcher/usage.html)和 [frpc](https://doc.natfrp.com/frpc/usage.html)
- [飞牛应用开放平台](https://developer.fnnas.com/) 提供应用打包工具、统一网关和微应用 SDK
- [lego](https://github.com/go-acme/lego) 提供 ACME 客户端和 DNS 验证功能
- [age](https://github.com/FiloSottile/age) 用于加密配置备份
