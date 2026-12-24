import type { Network } from "../api"

// 节点目录默认按编号排列，弹窗优先选择低负载节点
export const allNodes = {
  tier: "全部等级", region: "全部地区",
  web: false, udp: false, game: false, available: false, byLoad: false,
}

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
    // 平台也允许名称含“多线”的节点用于公开游戏
    const game = Boolean(node.flag & 2048) || node.name.includes("多线")
    const features = [
      node.flag & 3 && "建站", node.flag & 32 && "UDP", game && "公开游戏",
      node.flag & 256 && "需认证", node.flag & 64 && "私有",
    ].filter(Boolean).join(" · ")
    return { ...node, id, status, tier, region, game, features, load: offline ? undefined : metric?.load }
  }).filter(node => {
    if ((protocol || filter.available) && node.status !== "可用") {
      return false
    }
    if (filter.tier !== "全部等级" && node.tier !== filter.tier || filter.region !== "全部地区" && node.region !== filter.region) {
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
