import useSWR from "swr"
import useSWRMutation from "swr/mutation"
import { name } from "../../package.json"

export interface State {
  pid: number // 启动器进程，停止时为 0
  since: number // 启动时间
  failure: string // 进程异常
  configured: boolean // 已保存访问密钥
  remoteConfigured: boolean // 启动器已设置远程控制密钥
  remoteSaved: boolean // 管理员允许查看本机保存的密码
  webuiConfigured: boolean // 官方 Web UI 已设置密码
  local: Record<number, LocalTunnel> | null // 当前启动器的隧道快照
  traffic: Record<number, Traffic> | null // 按隧道统计的本机流量
  settings: {
    auto_start_tunnels: number[] | null // 本机自启的隧道
    frpc_log_level: string // 日志级别
    frpc_force_tls: boolean // 强制加密
    frpc_traffic_opt: number // 连接优化策略
    remote_management: boolean // 官方远程管理
    remote_management_allow_config: boolean // 允许远程修改配置
    remote_management_allow_update: boolean // 允许远程执行更新
    bypassProxy: boolean // 启动器不使用系统代理
    customProxy: boolean // 已指定自定义代理
    autoUpdate: boolean // 启动器自动检查更新
    webui_port: number // 官方 Web UI 端口
    version: string // 启动器版本
    last_frpc_version: string // 本地客户端版本
  }
  providers: Provider[] // 已保存的 DNS 服务商
  certificates: Certificate[] // 工作目录中的证书
  logs: string[] // 最近的启动器日志
}

export interface LocalTunnel extends Pick<Tunnel, "id" | "name" | "type" | "note" | "remote" | "local_ip" | "local_port"> {
  enabled: boolean // 本机是否启用
  state: number // 启动器报告的进程状态
}

export interface Traffic {
  connections: number // 当前连接数
  upload: number // 已上传字节
  download: number // 已下载字节
}

export interface Provider {
  id: string // 服务商标识
  name: string // 自定义名称
  kind: string // 服务商类型
}

export interface Certificate {
  domain: string // frpc 使用的域名
  issuer: string // 颁发机构
  expires: number // 到期时间
  error: string // 证书检查结果
  provider: string // DNS 提供商
  task: string // 签发进度或错误
}

export interface Tunnel {
  id: number // 隧道编号
  name: string // 隧道名称
  note: string // 云端备注
  type: string // 隧道协议
  node: number // 节点编号
  local_ip: string // 目标地址
  local_port: number // 目标端口
  remote: string // 公网端口或域名
  online: boolean // 账户在线状态
  status: number // 平台限制状态
  status_reason: string // 平台限制原因
  https: string // 自动 HTTPS 设置
  options: string // 可编辑的额外参数
  hasPass: boolean // 已设置访问密码，原值不下发
  locks: {
    edit: boolean // 已锁定编辑
    migrate: boolean // 已锁定迁移
    delete: boolean // 已锁定删除
  }
}

export interface Account {
  id: number // 账户编号
  name: string // 用户名
  speed: string // 带宽上限
  tunnels: number // 隧道配额
  traffic: [number, number] // 今日已用与总剩余字节数
  group: {
    name: string // 用户组
    level: number // 可用的节点等级
    expires: number // 用户组到期时间
  }
  ban?: {
    title: string // 账户限制
    reason: string // 限制原因
  }
}

export interface Network {
  account: Account | null // 账户信息加载失败时不展示用量
  nodes: Record<number, {
    name: string // 节点名称
    host: string // 节点域名
    band: string // 可用带宽
    description: string // 线路或使用说明
    vip: number // 最低用户组等级
    flag: number // 节点能力标记
  }>
  tunnels: Tunnel[] // 账户隧道
  tunnelsLoaded: boolean // 是否读到隧道列表
  warnings: string[] // 部分接口请求失败
  stats: {
    time: number // 统计时间
    nodes: {
      id: number // 节点编号
      load: number // 负载百分比
      online: number // 负值表示离线
    }[] | null
  }
}

export type Run = (path: string, data: object, message: string) => Promise<void>

interface Action {
  path: string // 管理操作的接口
  data: object // 提交内容，仅作为请求参数
}

// 批量创建部分成功时同时返回已创建的隧道和未完成项
type ActionResult = true | Pick<Tunnel, "id" | "remote"> | {
  created: Pick<Tunnel, "id" | "name" | "remote">[] // 批量创建结果
  warning?: string // 未完成项及错误原因
} | {
  warning: string // 删除后仍需用户处理的问题
}

/**
 * 概览、隧道与日志页加快本机状态刷新，账户数据独立更新
 * @param live 是否需要本机实时统计
 */
export function useManager(live: boolean) {
  const local = useSWR<State, Error>("state", read<State>, {
    refreshInterval: state => live && state?.pid ? 3000 : 8000,
  })
  const cloud = useSWR<Network, Error>(local.data?.configured ? "network" : null, read<Network>, { refreshInterval: 60000 })
  const action = useSWRMutation<ActionResult, Error, string, Action>("state", (_, { arg }) => read<ActionResult>(arg.path, arg.data))

  // 手动刷新时同时更新两个数据源
  function handleRefresh() {
    void local.mutate()
    void cloud.mutate()
  }

  /**
   * SWR 在写入后自动刷新本地状态，切换账户时先清空旧隧道
   * @param path 管理接口
   * @param data 操作参数
   */
  async function run(path: string, data: object) {
    const result = await action.trigger({ path, data })
    if (path === "settings" || path === "restore") {
      void cloud.mutate(undefined)
    } else if (path !== "dns" && path !== "acme" && !path.startsWith("remote")) {
      void cloud.mutate()
    }
    return result
  }

  return {
    state: local.data,
    network: cloud.data,
    networkFailed: Boolean(cloud.error),
    error: local.error ?? cloud.error,
    loading: local.isValidating || cloud.isValidating,
    busy: action.isMutating,
    handleRefresh,
    run,
  }
}

// 仅在用户主动检查时查询官方发布版本
export function useVersions() {
  return useSWRMutation("versions", () => read<{ launcher: string, frpc: string }>("versions"))
}

/**
 * 按需下载备份或测试凭据，不改动管理数据缓存
 * @param path 独立操作接口
 */
export function usePost(path: string) {
  return useSWRMutation<Response, Error, string, object>(path, (key, { arg }) => request(key, arg))
}

/**
 * 读取管理服务的 JSON 响应
 * @param path 接口名称
 * @param data 写入时提交的表单
 */
async function read<T>(path: string, data?: object): Promise<T> {
  return (await request(path, data)).json()
}

/**
 * 通过飞牛统一网关请求管理服务
 * @param path 接口名称
 * @param body 管理操作的表单数据
 */
async function request(path: string, body?: object) {
  const response = await fetch("/app/" + name + "/api/" + path, body && {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    throw new Error((await response.text()).trim() || "管理服务不可用")
  }
  return response
}

/**
 * 显示运行时长
 * @param since 启动时间，单位为秒
 */
export function duration(since: number) {
  const minutes = Math.max(0, Math.floor((Date.now() / 1000 - since) / 60))
  if (minutes < 1) {
    return "刚刚启动"
  }
  if (minutes < 60) {
    return "已运行 " + minutes + " 分钟"
  }
  return "已运行 " + Math.floor(minutes / 60) + " 小时 " + minutes % 60 + " 分钟"
}

/**
 * 按二进制单位展示流量
 * @param value 统计的字节数
 */
export function bytes(value: number) {
  const units = ["B", "KiB", "MiB", "GiB", "TiB"]
  let index = 0
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024
    index++
  }
  return value.toFixed(index ? 1 : 0) + " " + units[index]
}
