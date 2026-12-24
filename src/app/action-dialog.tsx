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
  onSubmit: (data: FormData) => Promise<void> // 确认操作
}

export function ActionDialog({ trigger, title, description, submit, className, children, onSubmit }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  /**
   * 保留失败时的表单内容
   * @param event 表单提交事件
   */
  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      await onSubmit(new FormData(event.currentTarget))
      setOpen(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "操作失败")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={value => {
      if (busy) return
      setOpen(value)
      setError("")
    }}>
      <DialogTrigger className={className} aria-label={title}>{trigger}</DialogTrigger>
      <DialogBackdrop />
      <DialogContent className="modal">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form onSubmit={handleSubmit} className="fields">
          {children}
          {error && <p role="alert" className="alert">{error}</p>}
          <div className="actions justify-end">
            <DialogClose disabled={busy}>取消</DialogClose>
            <Button className={submit === "删除" ? "danger" : "primary"} type="submit" disabled={busy} data-agent-confirm={title}>{busy ? "处理中…" : submit}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
