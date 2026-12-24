import {
  AlertDialog, AlertDialogBackdrop, AlertDialogClose, AlertDialogContent,
  AlertDialogDescription, AlertDialogTitle, createConfirm,
} from "@ui-sdk/react/alert-dialog"
import { ScrollRegion } from "./scroll-region"

interface Question {
  title: string // 操作对象
  description: string // 确认后的影响
  action: string // 确认按钮文案
  danger?: boolean // 中断服务或更换公网入口
}

// 同一个应用窗口只显示一个确认请求
export const ask = createConfirm<Question>()

export function ConfirmDialog() {
  return <AlertDialog controller={ask.controller}>
    <AlertDialogBackdrop />
    <AlertDialogContent<Question> className="modal">
      {({ payload }) => <>
        <ScrollRegion className="dialog-scroll">
          <AlertDialogTitle>{payload?.title}</AlertDialogTitle>
          <AlertDialogDescription>{payload?.description}</AlertDialogDescription>
        </ScrollRegion>
        <div className="actions dialog-actions justify-end">
          <AlertDialogClose>取消</AlertDialogClose>
          <AlertDialogClose value="confirm" className={payload?.danger ? "danger" : "primary"} data-agent-confirm={payload?.title}>
            {payload?.action}
          </AlertDialogClose>
        </div>
      </>}
    </AlertDialogContent>
  </AlertDialog>
}
