import { useState, type FormEvent } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { dateKey } from "@/schedule.js"
import type { Goal, GoalCheckIn } from "@/types"

interface GoalCheckInDialogProps {
  goal: Goal
  initialDate: string
  checkIns: GoalCheckIn[]
  onClose: () => void
  onSave: (date: string, note: string, value?: number) => Promise<boolean>
  onRemove: (date: string) => Promise<boolean>
}

export function GoalCheckInDialog({ goal, initialDate, checkIns, onClose, onSave, onRemove }: GoalCheckInDialogProps) {
  const today = dateKey()
  const latestDate = [today, goal.deadlineDate, goal.completedAt ? dateKey(new Date(goal.completedAt)) : ""]
    .filter(Boolean).sort()[0]
  const [date, setDate] = useState(initialDate)
  const [draft, setDraft] = useState<{ note: string; value: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const duration = goal.ruleType === "total_duration"
  const existing = checkIns.find((item) => item.goalId === goal.id && item.date === date)
  const note = draft?.note ?? existing?.note ?? ""
  const value = draft?.value ?? (existing?.value === undefined ? "" : String(existing.value))

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    try {
      if (await onSave(date, note.trim(), value === "" ? undefined : Number(value))) onClose()
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setSaving(true)
    try {
      if (await onRemove(date)) onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose() }}>
      <DialogContent className="glass-panel-surface max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>打卡记录 · {goal.title}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <Field>
            <FieldLabel htmlFor="ci-date">打卡日期</FieldLabel>
            <Input id="ci-date" type="date" required min={goal.startDate} max={latestDate} value={date}
              onChange={(event) => { setDate(event.target.value); setDraft(null) }} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ci-value">{duration ? "本次投入时长（分钟）" : "量化数值（选填，如分钟或题数）"}</FieldLabel>
            <Input id="ci-value" type="number" required={duration} min={duration ? 1 : 0} max={100000} step="any"
              value={value} onChange={(event) => setDraft({ note, value: event.target.value })} placeholder="例如：45" />
            {duration && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[15, 30, 45, 60, 90, 120].map((minutes) => (
                  <Button key={minutes} type="button" size="xs" aria-pressed={value === String(minutes)}
                    variant={value === String(minutes) ? "default" : "outline"}
                    className="rounded-full tabular-nums"
                    onClick={() => setDraft({ note, value: String(minutes) })}>
                    {minutes}分
                  </Button>
                ))}
              </div>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="ci-note">打卡备注（选填）</FieldLabel>
            <Input id="ci-note" value={note} maxLength={120} onChange={(event) => setDraft({ note: event.target.value, value })} />
          </Field>
          <DialogFooter className="flex-row flex-wrap justify-end gap-2">
            {existing && (
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void remove()}>撤销这次打卡</Button>
            )}
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>取消</Button>
            <Button type="submit" size="sm" disabled={saving}>保存打卡</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
