import type { Network } from "../api"

// 节点目录默认按编号排列，弹窗优先选择低负载节点
export const allNodes = {
  tier: "全部等级", region: "全部地区",
  lines: [] as string[], statuses: [] as string[],
  web: false, udp: false, game: false, byLoad: false,
}

// 各能力可与线路和地区组合筛选
export const capabilities = [["web", "支持建站"], ["udp", "支持 UDP"], ["game", "允许公开游戏"]] as const

/**
 * 列表和选择器按同一顺序展示当前条件
 * @param filter 当前生效的筛选
 */
export function describeFilter(filter: typeof allNodes) {
  return [
    filter.tier !== allNodes.tier && filter.tier,
    filter.region !== allNodes.region && filter.region,
    ...filter.lines, ...filter.statuses,
    ...capabilities.map(([key, name]) => filter[key] && name),
  ].filter(Boolean)
}

// API 只标记是否为内地节点，按名称细分，未识别的名称保留在大区中
export const areas = [
  ["华东", /上海|江苏|南京|徐州|镇江|常州|浙江|杭州|宁波|安徽|合肥|福建|江西|南昌|山东|济南|枣庄/],
  ["华中", /河南|郑州|湖北|武汉|湖南|长沙/],
  ["华南", /广东|广州|深圳|东莞|广西|南宁|海南/],
  ["西南", /重庆|四川|成都|贵州|云南|昆明|西藏/],
  ["华北 / 东北", /北京|天津|河北|石家庄|山西|内蒙古|辽宁|吉林|黑龙江/],
  ["西北", /陕西|西安|甘肃|青海|宁夏|新疆/],
  ["港澳台", /香港|澳门|台湾/],
  ["亚太", /日本|新加坡|越南|韩国|澳大利亚|泰国|马来西亚|印度尼西亚|菲律宾/],
  ["欧美及其他", /美国|加拿大|德国|英国|法国|荷兰|南非/],
] as const

/**
 * 统一目录与隧道表单的能力、权限和负载判断
 * @param network 账户和节点快照
 * @param filter 节点筛选项
 * @param protocol 表单当前选定的协议
 */
export function listNodes(network: Network, filter: typeof allNodes, protocol?: string) {
  const stats = new Map(network.stats.nodes?.map(item => [item.id, item]))
  const nodes = Object.entries(network.nodes).map(([id, node]) => {
    const metric = stats.get(Number(id))
    const offline = Boolean(node.flag & 512) || Boolean(metric && metric.online < 0)
    const restricted = network.account && (network.account.ban || node.vip > network.account.group.level)
    const status = offline ? "离线" : !(node.flag & 4) ? "满载" : restricted ? "无权限" : "可用"
    const region = node.flag & 8 ? "中国内地" : "境外及港澳台"
    const tier = node.vip ? "VIP" : "普通"
    const area = areas.find(([, pattern]) => pattern.test(node.name))?.[0]
    const line = /三线|多线|双线|电信|联通|移动/.exec(node.name)?.[0]
    const game = Boolean(node.flag & 2048)
    const features = [
      node.flag & 3 && "建站", node.flag & 32 && "UDP", game && "公开游戏",
      node.flag & 256 && "需认证", node.flag & 64 && "私有",
    ].filter(Boolean).join(" · ")
    return { ...node, id, status, tier, region, area, line, game, features, load: offline ? undefined : metric?.load }
  }).filter(node => {
    if (protocol ? node.status !== "可用" : filter.statuses.length && !filter.statuses.includes(node.status)) {
      return false
    }
    if (filter.tier !== "全部等级" && node.tier !== filter.tier) {
      return false
    }
    if (filter.region !== "全部地区" && filter.region !== node.region && filter.region !== node.area) {
      return false
    }
    if (filter.lines.length && !filter.lines.includes(node.line ?? "")) {
      return false
    }
    if ((filter.web || protocol === "http" || protocol === "https") && !(node.flag & 3)) {
      return false
    }
    if ((filter.udp || protocol === "udp" || protocol === "eudp") && !(node.flag & 32)) {
      return false
    }
    return !filter.game || node.game
  })
  if (filter.byLoad) {
    nodes.sort((a, b) => (a.load ?? Infinity) - (b.load ?? Infinity))
  }
  return nodes
}
