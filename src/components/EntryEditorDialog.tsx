import { useEffect, useState, type FormEvent } from "react"
import { cn } from "cn"
import {
  CheckIcon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  WandSparklesIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { normalizeEntry, validateEntry } from "@/data/repository.js"
import {
  addDays,
  dateKey,
  dayNumber,
  defaultColorForEntry,
  defaultPrepDays,
  displayDate,
  isDateKey,
  isMilestoneEntry,
  parseQuickEntry,
  PASTEL_COLORS,
  timeLabel,
} from "@/schedule.js"
import {
  COLOR_META,
  type EntryCategory,
  type EntryKind,
  type PastelColor,
  type ScheduleEntry,
  type SubtaskItem,
} from "@/types"

interface EntryEditorDialogProps {
  open: boolean
  editingEntry: ScheduleEntry | null
  defaultDate: string
  allEntries: ScheduleEntry[]
  onOpenChange: (open: boolean) => void
  onSave: (entry: ScheduleEntry, isEdit: boolean) => void
  onDelete: (id: string) => void
}

const KIND_ITEMS = [
  { value: "event", label: "日程" },
  { value: "milestone", label: "考试 / 比赛" },
  { value: "task", label: "待办事项" },
  { value: "notice", label: "提醒" },
]

const CATEGORY_ITEMS = [
  { value: "备考", label: "备考" },
  { value: "课程", label: "课程" },
  { value: "校园", label: "校园" },
  { value: "生活", label: "生活" },
]

const PREP_PRESETS = ["14", "30", "45", "60", "90"]

function makeId(prefix = "id") {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`
}

export function EntryEditorDialog({
  open,
  editingEntry,
  defaultDate,
  allEntries,
  onOpenChange,
  onSave,
  onDelete,
}: EntryEditorDialogProps) {
  const isEdit = Boolean(editingEntry?.id)

  const [quickText, setQuickText] = useState("")
  const [quickHint, setQuickHint] = useState<{ text: string; isWarning: boolean } | null>(null)
  const [title, setTitle] = useState("")
  const [kind, setKind] = useState<EntryKind>("event")
  const [category, setCategory] = useState<EntryCategory>("备考")
  const [color, setColor] = useState<PastelColor>("purple")
  const [date, setDate] = useState(defaultDate)
  const [endDate, setEndDate] = useState(defaultDate)
  const [allDay, setAllDay] = useState(false)
  const [start, setStart] = useState("09:00")
  const [end, setEnd] = useState("10:30")
  const [prepDays, setPrepDays] = useState<number>(0)
  const [linkId, setLinkId] = useState<string>("__none__")
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([])
  const [subInput, setSubInput] = useState("")
  const [formError, setFormError] = useState("")

  useEffect(() => {
    if (!open) return
    setQuickText("")
    setQuickHint(null)
    setSubInput("")
    setFormError("")

    if (editingEntry) {
      const k: EntryKind = editingEntry.kind || (editingEntry.isMilestone ? "milestone" : "event")
      setTitle(editingEntry.title || "")
      setKind(k)
      setCategory(editingEntry.category || "备考")
      setColor(editingEntry.color || "purple")
      setDate(editingEntry.date)
      setEndDate(editingEntry.endDate || editingEntry.date)
      setAllDay(Boolean(editingEntry.allDay))
      setStart(editingEntry.start || "")
      setEnd(editingEntry.end || "")
      setPrepDays(editingEntry.prepDays ?? 0)
      setLinkId(editingEntry.linkId || "__none__")
      setSubtasks((editingEntry.subtasks || []).map((s) => ({ ...s })))
    } else {
      const initialDate = isDateKey(defaultDate) ? defaultDate : dateKey()
      setTitle("")
      setKind("event")
      setCategory("备考")
      setColor("purple")
      setDate(initialDate)
      setEndDate(initialDate)
      setAllDay(true)
      setStart("")
      setEnd("")
      setPrepDays(0)
      setLinkId("__none__")
      setSubtasks([])
    }
  }, [open, editingEntry, defaultDate])

  const linkableItems = [
    { value: "__none__", label: "不关联" },
    ...allEntries
      .filter(
        (item) =>
          (item.kind === "event" || isMilestoneEntry(item)) &&
          item.id !== editingEntry?.id
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({
        value: item.id,
        label: `${item.title} ${displayDate(item.date)}`,
      })),
  ]

  const handleQuickParse = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = quickText.trim()
    if (!trimmed) return
    const parsed = parseQuickEntry(trimmed, dateKey(), date || defaultDate)
    if (parsed.title) setTitle(parsed.title)
    const nextKind = (parsed.kind || "event") as EntryKind
    setKind(nextKind)
    if (parsed.category) setCategory(parsed.category as EntryCategory)
    if (parsed.color) setColor(parsed.color as PastelColor)
    if (parsed.date) setDate(parsed.date)
    if (parsed.endDate) setEndDate(parsed.endDate)
    setAllDay(Boolean(parsed.allDay))
    setStart(parsed.start || "")
    setEnd(parsed.end || "")
    setPrepDays(parsed.prepDays ?? 0)
    setFormError("")

    if (parsed.warning) {
      setQuickHint({ text: parsed.warning, isWarning: true })
    } else {
      const refYear = dateKey().slice(0, 4)
      const msNote = parsed.isMilestone ? ` 考试 / 比赛（提前 ${parsed.prepDays} 天）` : ""
      setQuickHint({
        text: `已识别：${displayDate(parsed.date, false, refYear)} ${timeLabel(parsed)}${msNote}`,
        isWarning: false,
      })
    }
  }

  const handleStartDateChange = (nextDate: string) => {
    if (isDateKey(nextDate) && isDateKey(date) && isDateKey(endDate)) {
      const span = Math.max(0, dayNumber(endDate) - dayNumber(date))
      const shifted = addDays(nextDate, span)
      if (isDateKey(shifted)) setEndDate(shifted)
    } else if (isDateKey(nextDate)) {
      setEndDate(nextDate)
    }
    setDate(nextDate)
  }

  const handleAddSubtask = () => {
    const text = subInput.trim()
    if (!text) return
    setSubtasks((prev) => [...prev, { id: makeId("sub"), text, done: false }])
    setSubInput("")
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      setFormError("请输入 1–120 字的安排名称。")
      return
    }
    const effectiveAllDay = kind === "notice" ? true : allDay
    const normalized = normalizeEntry({
      id: editingEntry?.id || makeId("entry"),
      title: title.trim(),
      kind,
      isMilestone: kind === "milestone",
      category,
      color,
      date,
      endDate,
      allDay: effectiveAllDay,
      start: effectiveAllDay ? "" : start,
      end: effectiveAllDay ? "" : end,
      prepDays: kind === "task" || kind === "notice" ? 0 : Number(prepDays) || 0,
      subtasks: kind === "notice" ? [] : subtasks,
      linkId: kind === "task" && linkId !== "__none__" ? linkId : "",
      done: kind !== "notice" && Boolean(editingEntry?.done),
    }) as ScheduleEntry

    const error = validateEntry(normalized)
    if (error) {
      setFormError(error)
      return
    }

    setFormError("")
    onSave(normalized, isEdit)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel-surface max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold tracking-tight">
            {isEdit ? "编辑安排" : "新建安排"}
          </DialogTitle>
        </DialogHeader>

        {/* Smart Natural Language Quick-Add */}
        {!isEdit && (
          <form
            onSubmit={handleQuickParse}
            className="flex flex-col gap-2 rounded-2xl border-[0.5px] border-primary/12 bg-accent/60 p-3"
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold text-accent-foreground">
              <WandSparklesIcon className="size-3.5 text-primary" />
              <span>快速填写</span>
            </div>
            <InputGroup className="h-9 rounded-xl bg-background/95">
              <InputGroupAddon>
                <SparklesIcon className="text-primary" />
              </InputGroupAddon>
              <InputGroupInput
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                maxLength={120}
                placeholder="例如：明天下午三点上课"
                className="text-xs"
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton type="submit" variant="default" size="xs">
                  识别
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
            {quickHint && (
              <p
                className={cn(
                  "text-xs",
                  quickHint.isWarning ? "text-destructive" : "text-accent-foreground/85"
                )}
              >
                {quickHint.text}
              </p>
            )}
          </form>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup className="gap-3.5">
            <Field data-invalid={Boolean(formError && !title.trim()) || undefined}>
              <FieldLabel htmlFor="entry-title">名称</FieldLabel>
              <Input
                id="entry-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                placeholder="例如：英语六级考试"
                aria-invalid={Boolean(formError && !title.trim()) || undefined}
              />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>类型</FieldLabel>
                <Select
                  items={KIND_ITEMS}
                  value={kind}
                  onValueChange={(val) => {
                    if (!val) return
                    const nextKind = val as EntryKind
                    setKind(nextKind)
                    if (nextKind === "milestone" && prepDays === 0) {
                      setPrepDays(defaultPrepDays(title))
                    }
                    if (nextKind === "notice") {
                      setAllDay(true)
                    }
                  }}
                >
                  <SelectTrigger className="w-full bg-background/80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {KIND_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel>分类</FieldLabel>
                <Select
                  items={CATEGORY_ITEMS}
                  value={category}
                  onValueChange={(val) => {
                    if (!val) return
                    const nextCat = val as EntryCategory
                    setCategory(nextCat)
                    if (!isEdit) {
                      setColor(
                        defaultColorForEntry({
                          category: nextCat,
                          kind,
                          title,
                        }) as PastelColor
                      )
                    }
                  }}
                >
                  <SelectTrigger className="w-full bg-background/80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {CATEGORY_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {/* Start / End Dates */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="entry-date">开始日期</FieldLabel>
                <Input
                  id="entry-date"
                  type="date"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={date}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className="bg-background/80 tabular-nums"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="entry-end-date">结束日期</FieldLabel>
                <Input
                  id="entry-end-date"
                  type="date"
                  min={date || "0001-01-01"}
                  max="9999-12-31"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-background/80 tabular-nums"
                />
              </Field>
            </div>

            {kind !== "notice" && (
              <Field
                orientation="horizontal"
                className="justify-between rounded-xl border-[0.5px] border-border/70 bg-muted/35 px-3 py-2"
              >
                <FieldLabel htmlFor="entry-all-day" className="cursor-pointer">
                  全天安排
                </FieldLabel>
                <Switch
                  id="entry-all-day"
                  checked={allDay}
                  onCheckedChange={(checked) => setAllDay(Boolean(checked))}
                />
              </Field>
            )}

            {kind !== "notice" && !allDay && (
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="entry-start">开始时间</FieldLabel>
                  <Input
                    id="entry-start"
                    type="time"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                    className="bg-background/80 tabular-nums"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="entry-end">结束时间（选填）</FieldLabel>
                  <Input
                    id="entry-end"
                    type="time"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                    className="bg-background/80 tabular-nums"
                  />
                </Field>
              </div>
            )}

            <details>
              <summary>更多选项</summary>
              <FieldGroup>
            {/* 9-Color Pastel Swatches */}
            <Field>
              <FieldLabel>颜色</FieldLabel>
              <div
                role="radiogroup"
                aria-label="选择卡片配色"
                className="flex flex-wrap items-center gap-2 pt-0.5"
              >
                {(PASTEL_COLORS as PastelColor[]).map((swatch) => {
                  const selected = color === swatch
                  return (
                    <button
                      key={swatch}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      onKeyDown={(event) => {
                        const colors = PASTEL_COLORS as PastelColor[]
                        const index = colors.indexOf(swatch)
                        let next = index
                        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % colors.length
                        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index + colors.length - 1) % colors.length
                        else if (event.key === "Home") next = 0
                        else if (event.key === "End") next = colors.length - 1
                        else return
                        event.preventDefault()
                        setColor(colors[next])
                        const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
                        buttons?.[next].focus()
                      }}
                      aria-label={COLOR_META[swatch].label}
                      title={COLOR_META[swatch].label}
                      data-color={swatch}
                      onClick={() => setColor(swatch)}
                      className={cn(
                        "grid size-7 cursor-pointer place-items-center rounded-full border-[0.5px] border-border [background:var(--swatch-fill)] shadow-xs ",
                        selected && "ring-[0.5px] ring-foreground ring-offset-2 ring-offset-background"
                      )}
                    >
                      {selected && (
                        <CheckIcon
                          className="size-3.5 stroke-[2.6] text-(--solid-ink)"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            </Field>

            {/* Prep Days for Milestones & Events */}
            {(kind === "milestone" || kind === "event") && (
              <Field>
                <FieldLabel htmlFor="entry-prep-days">
                  提前准备（天）
                </FieldLabel>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    id="entry-prep-days"
                    type="number"
                    min={0}
                    max={730}
                    value={prepDays}
                    onChange={(e) => setPrepDays(Math.max(0, Number(e.target.value) || 0))}
                    className="w-24 bg-background/80 tabular-nums"
                  />
                  <ToggleGroup
                    size="sm"
                    spacing={1}
                    value={[String(prepDays)]}
                    onValueChange={(vals) => {
                      if (vals[0]) setPrepDays(Number(vals[0]))
                    }}
                  >
                    {PREP_PRESETS.map((preset) => (
                      <ToggleGroupItem
                        key={preset}
                        value={preset}
                        variant="outline"
                        className="rounded-full px-2.5 text-xs tabular-nums"
                      >
                        {preset}天
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </div>
              </Field>
            )}

            {/* Link Parent Event/Milestone for Tasks */}
            {kind === "task" && (
              <Field>
                <FieldLabel>关联日程</FieldLabel>
                <Select
                  items={linkableItems}
                  value={linkId}
                  onValueChange={(val) => val && setLinkId(val)}
                >
                  <SelectTrigger className="w-full bg-background/80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {linkableItems.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            )}

            {/* Subtasks Checklist */}
            {kind !== "notice" && (
              <Field>
                <FieldLabel>子任务</FieldLabel>
                {subtasks.length > 0 && (
                  <ul className="flex flex-col gap-1.5 pb-1">
                    {subtasks.map((sub, idx) => (
                      <li
                        key={sub.id}
                        className="flex items-center gap-2 rounded-xl border-[0.5px] border-border/60 bg-muted/35 px-3 py-1.5 text-xs"
                      >
                        <Checkbox
                          checked={sub.done}
                          onCheckedChange={() =>
                            setSubtasks((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, done: !s.done } : s))
                            )
                          }
                        />
                        <span
                          className={cn(
                            "flex-1",
                            sub.done && "line-through opacity-55"
                          )}
                        >
                          {sub.text}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label="移除子任务"
                          onClick={() =>
                            setSubtasks((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          <Trash2Icon />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <InputGroup className="h-9 rounded-xl bg-background/80">
                  <InputGroupInput
                    value={subInput}
                    onChange={(e) => setSubInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault()
                        handleAddSubtask()
                      }
                    }}
                    maxLength={120}
                    placeholder="添加子任务"
                    className="text-xs"
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={handleAddSubtask}
                    >
                      <PlusIcon data-icon="inline-start" />
                      添加
                    </InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>
              </Field>
            )}

              </FieldGroup>
            </details>

            {formError && (
              <FieldError className="flex items-center gap-1.5">
                <Badge variant="destructive">请检查输入</Badge>
                <span>{formError}</span>
              </FieldError>
            )}
          </FieldGroup>

          <DialogFooter className="-mx-5 -mb-5 flex-row items-center justify-between gap-2 rounded-b-3xl border-t-[0.5px] bg-muted/40 px-5 py-3.5 sm:justify-between">
            {isEdit && editingEntry ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => onDelete(editingEntry.id)}
                className="rounded-full"
              >
                <Trash2Icon data-icon="inline-start" />
                删除
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                className="rounded-full"
              >
                取消
              </Button>
            )}
            <Button type="submit" size="sm" className="rounded-full px-5">
              保存安排
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
