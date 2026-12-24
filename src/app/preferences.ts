import { createContext, use, useState } from "react"

// 只在此浏览器保存显示偏好和隧道编号
const storageKey = "sakurafrp-fnos.preferences"
const defaults = {
  stars: [] as number[],
  pin: true,
  sort: "运行状态",
  descending: false,
  noteFirst: false,
  doubleStart: false,
  advanced: false,
  wrap: true,
  newestFirst: true,
}

type Preferences = typeof defaults

export const PreferencesContext = createContext({
  ...defaults, saved: true, change: (_values: Partial<Preferences>) => {},
})

// 保持同一窗口内的概览、列表与设置同步
export function usePreferences() {
  return use(PreferencesContext)
}

// 浏览器禁用存储时，偏好仍在当前窗口生效
export function useBrowserPreferences() {
  const [settings, setSettings] = useState(readPreferences)
  const [saved, setSaved] = useState(true)

  /**
   * 仅替换发生变化的选项
   * @param values 本次修改的偏好
   */
  function change(values: Partial<Preferences>) {
    const next = { ...settings, ...values }
    setSettings(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }

  return { ...settings, saved, change }
}

// 从浏览器存储读取已知偏好，遗漏项沿用默认值
function readPreferences(): Preferences {
  try {
    const values = JSON.parse(localStorage.getItem(storageKey) ?? "{}")
    return {
      stars: Array.isArray(values.stars) ? values.stars.filter(Number.isInteger) : [],
      pin: values.pin !== false,
      sort: ["名称", "编号", "节点", "类型"].includes(values.sort) ? values.sort : defaults.sort,
      descending: values.descending === true,
      noteFirst: values.noteFirst === true,
      doubleStart: values.doubleStart === true,
      advanced: values.advanced === true,
      wrap: values.wrap !== false,
      newestFirst: values.newestFirst !== false,
    }
  } catch {
    return defaults
  }
}
