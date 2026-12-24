import { useState, type ReactNode, type SubmitEvent } from "react"
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@ui-sdk/react/dialog"
import { Button } from "@ui-sdk/react/button"

interface Props {
  trigger: ReactNode // 入口
  title: string // 对话框标题
  description: string // 操作影响
  submit: string // 确认按钮
  className?: string // 入口样式
  children?: ReactNode // 表单字段
  onOpen?: () => void // 打开时还原表单状态
  onTest?: (data: FormData) => Promise<string> // 仅测试当前输入
  onSubmit: (data: FormData) => Promise<void | false> // 取消二次确认时保留表单
}

export function ActionDialog({ trigger, title, description, submit, className, children, onOpen, onTest, onSubmit }: Props) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState<"test" | "submit" | null>(null)
  const busy = pending !== null
  const [error, setError] = useState("")
  const [result, setResult] = useState("")

  /**
   * 保留失败时的表单内容
   * @param event 表单提交事件
   */
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const testing = event.nativeEvent.submitter?.getAttribute("value") === "test"
    setPending(testing ? "test" : "submit")
    setError("")
    setResult("")
    try {
      const data = new FormData(event.currentTarget)
      if (onTest && testing) {
        setResult(await onTest(data))
      } else {
        if (await onSubmit(data) !== false) {
          setOpen(false)
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "操作失败")
    } finally {
      setPending(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={value => {
      if (busy) return
      if (value) {
        onOpen?.()
      }
      setOpen(value)
      setResult("")
      setError("")
    }}>
      <DialogTrigger className={className} aria-label={title}>{trigger}</DialogTrigger>
      <DialogBackdrop />
      <DialogContent className="modal">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form onSubmit={handleSubmit} onInput={() => {
          setResult("")
          setError("")
        }} className="fields">
          {children}
          {result && <p role="status" className="online">{result}</p>}
          {error && <p role="alert" className="alert">{error}</p>}
          <div className="actions justify-end">
            {onTest && <Button type="submit" value="test" formNoValidate disabled={busy} className="mr-auto">{pending === "test" ? "测试中…" : "测试"}</Button>}
            <DialogClose disabled={busy}>取消</DialogClose>
            <Button className={submit === "删除" ? "danger" : "primary"} type="submit" disabled={busy} data-agent-confirm={title}>{pending === "submit" ? "处理中…" : submit}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
