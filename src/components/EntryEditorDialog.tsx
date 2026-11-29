import { useEffect, useMemo, useState, type FormEvent } from "react"
import { cn } from "cn"
import {
  CalendarIcon,
  CheckIcon,
  FlagIcon,
  Link2Icon,
  MapPinIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  WandSparklesIcon,
  XIcon,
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
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { DateRangePickerDialog } from "@/components/DateRangePickerDialog"
import { TimeWheelPicker } from "@/components/TimeWheelPicker"
import { normalizeEntry, validateEntry } from "@/data/repository.js"
import {
  dateKey,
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
  CATEGORY_OPTIONS,
  COLOR_META,
  KIND_META,
  KIND_OPTIONS,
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
  defaultKind: EntryKind
  allEntries: ScheduleEntry[]
  onOpenChange: (open: boolean) => void
  onSave: (entry: ScheduleEntry, isEdit: boolean) => void
  onDelete: (id: string) => void
}

const PREP_PRESETS = ["0", "14", "30", "45", "60", "90"]

function makeId(prefix = "id") {
  return `${prefix}-${crypto.randomUUID().slice(0, 12)}`
}

export function EntryEditorDialog({
  open,
  editingEntry,
  defaultDate,
  defaultKind,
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
  const [isMilestone, setIsMilestone] = useState(false)
  const [category, setCategory] = useState<EntryCategory>("备考")
  const [color, setColor] = useState<PastelColor>("purple")
  const [date, setDate] = useState(defaultDate)
  const [endDate, setEndDate] = useState(defaultDate)
  const [allDay, setAllDay] = useState(true)
  const [start, setStart] = useState("09:00")
  const [end, setEnd] = useState("10:30")
  const [prepDays, setPrepDays] = useState<number>(0)
  const [linkId, setLinkId] = useState<string>("")
  const [linkSearch, setLinkSearch] = useState("")
  const [location, setLocation] = useState("")
  const [note, setNote] = useState("")
  const [subtasks, setSubtasks] = useState<SubtaskItem[]>([])
  const [subInput, setSubInput] = useState("")
  const [formError, setFormError] = useState("")
  const [datePickerOpen, setDatePickerOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    setQuickText("")
    setQuickHint(null)
    setSubInput("")
    setLinkSearch("")
    setFormError("")
    setDatePickerOpen(false)

    if (editingEntry) {
      const ms = isMilestoneEntry(editingEntry)
      setTitle(editingEntry.title || "")
      setKind(editingEntry.kind || "event")
      setIsMilestone(ms)
      setCategory(editingEntry.category || "备考")
      setColor(editingEntry.color || "purple")
      setDate(editingEntry.date)
      setEndDate(editingEntry.endDate || editingEntry.date)
      setAllDay(Boolean(editingEntry.allDay))
      setStart(editingEntry.start || "09:00")
      setEnd(editingEntry.end || "")
      setPrepDays(editingEntry.prepDays ?? (ms ? defaultPrepDays(editingEntry.title) : 0))
      setLinkId(editingEntry.linkId || "")
      setLocation(editingEntry.location || "")
      setNote(editingEntry.note || "")
      setSubtasks((editingEntry.subtasks || []).map((s) => ({ ...s })))
    } else {
      const initialDate = isDateKey(defaultDate) ? defaultDate : dateKey()
      setTitle("")
      setKind(defaultKind)
      setIsMilestone(false)
      setCategory("备考")
      setColor("purple")
      setDate(initialDate)
      setEndDate(initialDate)
      setAllDay(true)
      setStart("09:00")
      setEnd("10:00")
      setPrepDays(0)
      setLinkId("")
      setLocation("")
      setNote("")
      setSubtasks([])
    }
  }, [open, editingEntry, defaultDate, defaultKind])

  const today = dateKey()
  const refYear = today.slice(0, 4)

  const linkableEvents = useMemo(
    () =>
      allEntries
        .filter(
          (item) =>
            item.kind === "event" &&
            item.id !== editingEntry?.id &&
            item.ownerId === "self"
        )
        .sort((a, b) => {
          const aUpcoming = a.date >= today ? 0 : 1
          const bUpcoming = b.date >= today ? 0 : 1
          return aUpcoming - bUpcoming || a.date.localeCompare(b.date)
        }),
    [allEntries, editingEntry?.id, today]
  )

  const filteredLinkableEvents = useMemo(() => {
    const q = linkSearch.trim().toLowerCase()
    if (!q) return linkableEvents.slice(0, 6)
    return linkableEvents.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.date.includes(q)
    )
  }, [linkableEvents, linkSearch])

  const selectedLinkedEvent = useMemo(
    () => linkableEvents.find((item) => item.id === linkId) || null,
    [linkableEvents, linkId]
  )

  const handleQuickParse = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = quickText.trim()
    if (!trimmed) return
    const parsed = parseQuickEntry(trimmed, today, date || defaultDate)
    if (parsed.title) setTitle(parsed.title)
    const nextKind = (parsed.kind || "event") as EntryKind
    setKind(nextKind)
    setIsMilestone(Boolean(parsed.isMilestone))
    if (parsed.category) setCategory(parsed.category as EntryCategory)
    if (parsed.color) setColor(parsed.color as PastelColor)
    if (parsed.date) setDate(parsed.date)
    if (parsed.endDate) setEndDate(nextKind === "task" ? parsed.date : parsed.endDate)
    setAllDay(Boolean(parsed.allDay))
    setStart(parsed.start || "09:00")
    setEnd(parsed.end || "")
    setPrepDays(parsed.prepDays ?? 0)
    setFormError("")

    if (parsed.warning) {
      setQuickHint({ text: parsed.warning, isWarning: true })
    } else {
      const msNote = parsed.isMilestone ? ` · 重要节点（提前 ${parsed.prepDays} 天）` : ""
      setQuickHint({
        text: `已识别：${displayDate(parsed.date, false, refYear)} ${timeLabel(parsed)}${msNote}`,
        isWarning: false,
      })
    }
  }

  const handleKindChange = (nextKind: EntryKind) => {
    setKind(nextKind)
    if (nextKind !== "event") {
      setIsMilestone(false)
      setPrepDays(0)
    }
    if (nextKind === "task") {
      setEndDate(date)
      setEnd("")
    }
  }

  const handleMilestoneToggle = (checked: boolean) => {
    setIsMilestone(checked)
    if (checked && prepDays === 0 && !editingEntry) {
      setPrepDays(defaultPrepDays(title))
    } else if (!checked) {
      setPrepDays(0)
    }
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
    const effectiveEndDate = kind === "task" ? date : endDate || date
    const effectiveEnd = allDay || kind === "task" ? "" : end
    const effectiveStart = allDay ? "" : start
    const normalized = normalizeEntry({
      ...(editingEntry || {}),
      id: editingEntry?.id || makeId("entry"),
      title: title.trim(),
      kind,
      isMilestone: kind === "event" && isMilestone,
      category,
      color,
      date,
      endDate: effectiveEndDate,
      allDay,
      start: effectiveStart,
      end: effectiveEnd,
      prepDays: kind === "event" && isMilestone ? Math.max(0, Number(prepDays)) : 0,
      subtasks: kind === "notice" ? [] : subtasks,
      linkId: kind === "task" ? linkId : "",
      done: kind !== "notice" && Boolean(editingEntry?.done),
      location: location.trim(),
      note: note.trim(),
    }) as ScheduleEntry

    const error = validateEntry(normalized)
    if (error) {
      setFormError(error)
      return
    }

    setFormError("")
    onSave(normalized, isEdit)
  }

  const isSingleDay = !endDate || endDate === date
  const dateDisplayText = isSingleDay
    ? `${displayDate(date, true, refYear)}（单日）`
    : `${displayDate(date, false, refYear)} – ${displayDate(endDate, false, refYear)}`

  return (
    <>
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
                <span>一句话快速识别</span>
              </div>
              <InputGroup className="h-9 rounded-xl bg-background/95">
                <InputGroupAddon>
                  <SparklesIcon className="text-primary" />
                </InputGroupAddon>
                <InputGroupInput
                  value={quickText}
                  onChange={(e) => setQuickText(e.target.value)}
                  maxLength={120}
                  placeholder="例如：明天下午三点上课 / 仅知晓 周五9点查分"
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
              {/* Entry Kind Segmented Control ("事项形式") */}
              <Field>
                <FieldLabel>事项形式</FieldLabel>
                <ToggleGroup
                  spacing={1}
                  size="sm"
                  value={[kind]}
                  onValueChange={(vals) => {
                    const next = vals[0] as EntryKind | undefined
                    if (next) handleKindChange(next)
                  }}
                  className="grid w-full grid-cols-3 rounded-2xl bg-muted/60 p-1"
                >
                  {KIND_OPTIONS.map((opt) => {
                    const Icon = KIND_META[opt.value].icon
                    return (
                      <ToggleGroupItem
                        key={opt.value}
                        value={opt.value}
                        className="h-8.5 rounded-xl text-xs font-semibold data-pressed:bg-background data-pressed:text-foreground data-pressed:shadow-xs"
                      >
                        <Icon className="size-3.5" />
                        <span>{opt.label}</span>
                      </ToggleGroupItem>
                    )
                  })}
                </ToggleGroup>
              </Field>

              {/* Title with dynamic placeholder */}
              <Field data-invalid={Boolean(formError && !title.trim()) || undefined}>
                <FieldLabel htmlFor="entry-title">名称</FieldLabel>
                <Input
                  id="entry-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  placeholder={KIND_META[kind].placeholder}
                  aria-invalid={Boolean(formError && !title.trim()) || undefined}
                />
              </Field>

              {/* Theme Tag ("主题标签") & Milestone toggle for Event */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>主题标签</FieldLabel>
                  <Select
                    items={CATEGORY_OPTIONS}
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
                            isMilestone,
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
                        {CATEGORY_OPTIONS.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                {/* Date Trigger Button (Airbnb-style Picker) */}
                <Field>
                  <FieldLabel>{kind === "task" ? "截止日期" : "日期范围"}</FieldLabel>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDatePickerOpen(true)}
                    className="h-9 w-full justify-start gap-2 rounded-xl bg-background/80 px-3 text-left text-xs font-medium tabular-nums"
                  >
                    <CalendarIcon className="size-3.5 shrink-0 text-primary" />
                    <span className="truncate">{dateDisplayText}</span>
                  </Button>
                </Field>
              </div>

              {/* Milestone switch (only for Event) */}
              {kind === "event" && (
                <div className="flex flex-col gap-2.5 rounded-2xl border-[0.5px] border-border/70 bg-muted/30 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="entry-milestone"
                      className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-foreground"
                    >
                      <FlagIcon className="size-3.5 text-primary" />
                      <span>重要节点（考试 / 比赛）</span>
                    </label>
                    <Switch
                      id="entry-milestone"
                      checked={isMilestone}
                      onCheckedChange={(checked) => handleMilestoneToggle(Boolean(checked))}
                    />
                  </div>
                  {isMilestone && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-muted-foreground">提前准备</span>
                      <Input
                        id="entry-prep-days"
                        type="number"
                        min={0}
                        max={730}
                        value={prepDays}
                        onChange={(e) => {
                          const raw = e.target.value
                          if (raw === "") {
                            setPrepDays(0)
                            return
                          }
                          const num = Number(raw)
                          if (Number.isFinite(num)) setPrepDays(Math.max(0, Math.min(730, Math.round(num))))
                        }}
                        className="h-7 w-16 rounded-lg bg-background/80 px-2 text-xs tabular-nums"
                      />
                      <span className="text-xs text-muted-foreground">天</span>
                      <div className="flex flex-wrap items-center gap-1">
                        {PREP_PRESETS.map((preset) => {
                          const val = Number(preset)
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setPrepDays(val)}
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors",
                                prepDays === val
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-background/80 text-muted-foreground hover:text-foreground"
                              )}
                            >
                              {val === 0 ? "无" : `${val}天`}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* All-day switch & Time Wheel Picker */}
              <Field
                orientation="horizontal"
                className="justify-between rounded-xl border-[0.5px] border-border/70 bg-muted/35 px-3 py-2"
              >
                <FieldLabel htmlFor="entry-all-day" className="cursor-pointer">
                  {kind === "task" ? "全天（不限具体时刻）" : "全天安排"}
                </FieldLabel>
                <Switch
                  id="entry-all-day"
                  checked={allDay}
                  onCheckedChange={(checked) => {
                    const nextAllDay = Boolean(checked)
                    setAllDay(nextAllDay)
                    if (!nextAllDay && !start) setStart("09:00")
                  }}
                />
              </Field>

              {!allDay && (
                <TimeWheelPicker
                  mode={kind === "task" ? "single" : "range"}
                  singleLabel="截止时间"
                  startTime={start}
                  endTime={end}
                  sameDay={isSingleDay}
                  onStartChange={setStart}
                  onEndChange={setEnd}
                />
              )}

              {/* Explicit Linked Event Selector for Tasks (promoted out of More Options) */}
              {kind === "task" && (
                <div className="flex flex-col gap-2 rounded-2xl border-[0.5px] border-border/70 bg-muted/30 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Link2Icon className="size-3.5 text-primary" />
                      关联所属日程
                    </span>
                    {selectedLinkedEvent && (
                      <button
                        type="button"
                        onClick={() => setLinkId("")}
                        className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <XIcon className="size-3" />
                        取消关联
                      </button>
                    )}
                  </div>

                  {selectedLinkedEvent ? (
                    <div className="flex items-center justify-between rounded-xl border-[0.5px] border-primary/30 bg-primary/8 px-3 py-2 text-xs">
                      <span className="truncate font-semibold text-foreground">
                        {selectedLinkedEvent.title}
                      </span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        {displayDate(selectedLinkedEvent.date, false, refYear)}
                      </span>
                    </div>
                  ) : linkableEvents.length === 0 ? (
                    <p className="text-xs text-muted-foreground">暂无可关联的日程</p>
                  ) : (
                    <>
                      <InputGroup className="h-8 rounded-xl bg-background/90">
                        <InputGroupAddon>
                          <SearchIcon className="size-3.5 text-muted-foreground" />
                        </InputGroupAddon>
                        <InputGroupInput
                          value={linkSearch}
                          onChange={(e) => setLinkSearch(e.target.value)}
                          placeholder="搜索日程名称或日期..."
                          className="text-xs"
                        />
                      </InputGroup>
                      <div className="flex flex-wrap gap-1.5">
                        {filteredLinkableEvents.map((ev) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setLinkId(ev.id)}
                            className="inline-flex max-w-full items-center gap-1 rounded-full border-[0.5px] border-border bg-background/90 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-accent"
                          >
                            {isMilestoneEntry(ev) && (
                              <FlagIcon className="size-3 shrink-0 text-primary" />
                            )}
                            <span className="truncate">{ev.title}</span>
                            <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                              {displayDate(ev.date, false, refYear)}
                            </span>
                          </button>
                        ))}
                        {filteredLinkableEvents.length === 0 && (
                          <span className="text-xs text-muted-foreground">未找到匹配日程</span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* More Options */}
              <details>
                <summary>更多选项（颜色、地点、备注、子项）</summary>
                <FieldGroup>
                  {/* 9-Color Pastel Swatches */}
                  <Field>
                    <FieldLabel>卡片颜色</FieldLabel>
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
                              if (event.key === "ArrowRight" || event.key === "ArrowDown")
                                next = (index + 1) % colors.length
                              else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
                                next = (index + colors.length - 1) % colors.length
                              else if (event.key === "Home") next = 0
                              else if (event.key === "End") next = colors.length - 1
                              else return
                              event.preventDefault()
                              setColor(colors[next])
                              const buttons =
                                event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
                                  '[role="radio"]'
                                )
                              buttons?.[next].focus()
                            }}
                            aria-label={COLOR_META[swatch].label}
                            title={COLOR_META[swatch].label}
                            data-color={swatch}
                            onClick={() => setColor(swatch)}
                            className={cn(
                              "grid size-7 cursor-pointer place-items-center rounded-full border-[0.5px] border-border [background:var(--swatch-fill)] shadow-xs",
                              selected &&
                                "ring-[0.5px] ring-foreground ring-offset-2 ring-offset-background"
                            )}
                          >
                            {selected && (
                              <CheckIcon className="size-3.5 stroke-[2.6] text-(--solid-ink)" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </Field>

                  {/* Location & Note */}
                  <Field>
                    <FieldLabel htmlFor="entry-location">地点（选填）</FieldLabel>
                    <InputGroup className="h-9 rounded-xl bg-background/80">
                      <InputGroupAddon>
                        <MapPinIcon className="size-3.5 text-muted-foreground" />
                      </InputGroupAddon>
                      <InputGroupInput
                        id="entry-location"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        maxLength={80}
                        placeholder="例如：图书馆三楼 / 教学楼 A302"
                        className="text-xs"
                      />
                    </InputGroup>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="entry-note">备注（选填）</FieldLabel>
                    <Textarea
                      id="entry-note"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={500}
                      rows={2}
                      placeholder="补充说明、携带物品或参考链接..."
                      className="rounded-xl bg-background/80 text-xs"
                    />
                  </Field>

                  {/* Subtasks Checklist */}
                  {kind !== "notice" && (
                    <Field>
                      <FieldLabel>条目内子项清单</FieldLabel>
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
                                    prev.map((s, i) =>
                                      i === idx ? { ...s, done: !s.done } : s
                                    )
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
                                aria-label="移除子项"
                                onClick={() =>
                                  setSubtasks((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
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
                          placeholder="添加条目内检查子项"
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

      <DateRangePickerDialog
        open={datePickerOpen}
        mode={kind === "task" ? "single" : "range"}
        startDate={date}
        endDate={endDate}
        onOpenChange={setDatePickerOpen}
        onConfirm={(nextStart, nextEnd) => {
          setDate(nextStart)
          setEndDate(kind === "task" ? nextStart : nextEnd)
        }}
      />
    </>
  )
}
