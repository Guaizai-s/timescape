import { useEffect, useMemo, useState, type FormEvent } from "react"
import { cn } from "cn"
import { CheckIcon, FlagIcon, Trash2Icon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatDuration, normalizeGoal, validateGoal } from "@/data/goals.js"
import { dateKey, displayDate, isMilestoneEntry, PASTEL_COLORS } from "@/schedule.js"
import {
  CATEGORY_OPTIONS,
  COLOR_META,
  GOAL_ICON_META,
  type EntryCategory,
  type Goal,
  type GoalIconKey,
  type GoalRuleType,
  type PastelColor,
  type ScheduleEntry,
} from "@/types"

interface GoalEditorDialogProps {
  open: boolean
  editingGoal: Goal | null
  allEntries: ScheduleEntry[]
  onOpenChange: (open: boolean) => void
  onSave: (goal: Goal, isEdit: boolean) => void
  onDelete: (id: string) => void
}

const RULE_OPTIONS: { value: GoalRuleType; label: string; desc: string }[] = [
  { value: "total_count", label: "总次数型", desc: "累计完成 N 次" },
  { value: "total_duration", label: "总时长型", desc: "累计投入 N 分钟" },
  { value: "weekly_freq", label: "周期频次", desc: "每周 M 次 × N 周" },
]

const DURATION_PRESETS = [
  { value: 300, label: "5小时" },
  { value: 600, label: "10小时" },
  { value: 1200, label: "20小时" },
  { value: 3000, label: "50小时" },
]

function makeId(prefix = "goal") {
  return `${prefix}-${crypto.randomUUID().slice(0, 10)}`
}

export function GoalEditorDialog({
  open,
  editingGoal,
  allEntries,
  onOpenChange,
  onSave,
  onDelete,
}: GoalEditorDialogProps) {
  const isEdit = Boolean(editingGoal?.id)
  const today = dateKey()

  const [title, setTitle] = useState("")
  const [category, setCategory] = useState<EntryCategory>("备考")
  const [icon, setIcon] = useState<GoalIconKey>("target")
  const [color, setColor] = useState<PastelColor>("purple")
  const [ruleType, setRuleType] = useState<GoalRuleType>("total_count")
  const [targetValue, setTargetValue] = useState<number>(30)
  const [weeklyTarget, setWeeklyTarget] = useState<number>(3)
  const [startDate, setStartDate] = useState(today)
  const [deadlineDate, setDeadlineDate] = useState("")
  const [linkedEntryId, setLinkedEntryId] = useState("__none__")
  const [showOnCalendar, setShowOnCalendar] = useState(true)
  const [formError, setFormError] = useState("")

  useEffect(() => {
    if (!open) return
    setFormError("")
    if (editingGoal) {
      setTitle(editingGoal.title)
      setCategory(editingGoal.category)
      setIcon(editingGoal.icon || "target")
      setColor(editingGoal.color || "purple")
      setRuleType(editingGoal.ruleType)
      setTargetValue(editingGoal.targetValue)
      setWeeklyTarget(editingGoal.weeklyTarget || 3)
      setStartDate(editingGoal.startDate || today)
      setDeadlineDate(editingGoal.deadlineDate || "")
      setLinkedEntryId(editingGoal.linkedEntryId || "__none__")
      setShowOnCalendar(editingGoal.showOnCalendar !== false)
    } else {
      setTitle("")
      setCategory("备考")
      setIcon("target")
      setColor("purple")
      setRuleType("total_count")
      setTargetValue(30)
      setWeeklyTarget(3)
      setStartDate(today)
      setDeadlineDate("")
      setLinkedEntryId("__none__")
      setShowOnCalendar(true)
    }
  }, [open, editingGoal, today])

  const milestoneOptions = useMemo(() => {
    const events = allEntries
      .filter((e) => e.kind === "event" && e.ownerId === "self")
      .sort((a, b) => Number(isMilestoneEntry(b)) - Number(isMilestoneEntry(a)) || a.date.localeCompare(b.date))
    return [
      { value: "__none__", label: "不关联日程" },
      ...events.map((e) => ({
        value: e.id,
        label: `${isMilestoneEntry(e) ? "★ " : ""}${e.title} (${displayDate(e.date)})`,
      })),
    ]
  }, [allEntries])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const goal = normalizeGoal({
      ...(editingGoal || {}),
      id: editingGoal?.id || makeId("goal"),
      title: title.trim(),
      category,
      icon,
      color,
      ruleType,
      targetValue,
      weeklyTarget: ruleType === "weekly_freq" ? weeklyTarget : undefined,
      startDate,
      deadlineDate,
      linkedEntryId: linkedEntryId === "__none__" ? "" : linkedEntryId,
      showOnCalendar,
    }) as Goal

    const err = validateGoal(goal)
    if (err) {
      setFormError(err)
      return
    }
    setFormError("")
    onSave(goal, isEdit)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel-surface max-h-[90dvh] overflow-y-auto rounded-3xl p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold tracking-tight">
            {isEdit ? "编辑目标" : "新建目标"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup className="gap-3.5">
            <Field>
              <FieldLabel htmlFor="goal-title">目标名称</FieldLabel>
              <Input
                id="goal-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={60}
                placeholder="例如：累计背单词 30 次 / 六级备考累计 600 分钟"
              />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel>主题标签</FieldLabel>
                <Select
                  items={CATEGORY_OPTIONS}
                  value={category}
                  onValueChange={(val) => val && setCategory(val as EntryCategory)}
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

              <Field>
                <FieldLabel>关联里程碑 / 日程</FieldLabel>
                <Select
                  items={milestoneOptions}
                  value={linkedEntryId}
                  onValueChange={(val) => {
                    if (!val) return
                    setLinkedEntryId(val)
                    const matched = allEntries.find((e) => e.id === val)
                    if (matched && !deadlineDate) {
                      setDeadlineDate(matched.date)
                    }
                  }}
                >
                  <SelectTrigger className="w-full bg-background/80">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {milestoneOptions.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {/* Goal Rule */}
            <Field>
              <FieldLabel>达标规则</FieldLabel>
              <ToggleGroup
                spacing={1}
                size="sm"
                value={[ruleType]}
                onValueChange={(vals) => {
                  const next = vals[0] as GoalRuleType | undefined
                  if (!next) return
                  setRuleType(next)
                  if (next === "total_count" && (targetValue < 5 || targetValue > 200)) setTargetValue(30)
                  if (next === "total_duration" && targetValue < 60) setTargetValue(600)
                  if (next === "weekly_freq" && targetValue > 24) setTargetValue(4)
                }}
                className="grid w-full grid-cols-3 rounded-2xl bg-muted/60 p-1"
              >
                {RULE_OPTIONS.map((opt) => (
                  <ToggleGroupItem
                    key={opt.value}
                    value={opt.value}
                    className="h-8.5 rounded-xl text-xs font-semibold data-pressed:bg-background data-pressed:text-foreground data-pressed:shadow-xs"
                  >
                    {opt.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </Field>

            {/* Numeric Targets */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl border-[0.5px] border-border/70 bg-muted/30 p-3">
              {ruleType === "weekly_freq" && (
                <Field>
                  <FieldLabel htmlFor="goal-weekly">每周打卡次数</FieldLabel>
                  <Input
                    id="goal-weekly"
                    type="number"
                    min={1}
                    max={7}
                    value={weeklyTarget}
                    onChange={(e) =>
                      setWeeklyTarget(Math.max(1, Math.min(7, Number(e.target.value) || 1)))
                    }
                    className="bg-background/90 tabular-nums"
                  />
                </Field>
              )}
              <Field className={ruleType === "weekly_freq" ? "" : "col-span-2"}>
                <FieldLabel htmlFor="goal-target">
                  {ruleType === "total_count"
                    ? "目标总次数"
                    : ruleType === "total_duration"
                      ? `目标总时长（分钟 · 约 ${formatDuration(targetValue)}）`
                      : "坚持周数"}
                </FieldLabel>
                <Input
                  id="goal-target"
                  type="number"
                  min={1}
                  max={ruleType === "total_duration" ? 100000 : 1000}
                  value={targetValue}
                  onChange={(e) => {
                    const max = ruleType === "total_duration" ? 100000 : 1000
                    setTargetValue(Math.max(1, Math.min(max, Number(e.target.value) || 1)))
                  }}
                  className="bg-background/90 tabular-nums"
                />
                {ruleType === "total_duration" && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {DURATION_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setTargetValue(preset.value)}
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors",
                          targetValue === preset.value
                            ? "bg-primary text-primary-foreground"
                            : "bg-background/85 text-muted-foreground hover:text-foreground"
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                )}
              </Field>
            </div>

            {/* Period dates */}
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="goal-start">开始日期</FieldLabel>
                <Input
                  id="goal-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-background/80 tabular-nums"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="goal-deadline">截止日期（选填）</FieldLabel>
                <Input
                  id="goal-deadline"
                  type="date"
                  min={startDate}
                  value={deadlineDate}
                  onChange={(e) => setDeadlineDate(e.target.value)}
                  className="bg-background/80 tabular-nums"
                />
              </Field>
            </div>

            {/* Icon & Color */}
            <Field>
              <FieldLabel>图标</FieldLabel>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(GOAL_ICON_META) as GoalIconKey[]).map((key) => {
                  const Icon = GOAL_ICON_META[key].icon
                  const active = icon === key
                  return (
                    <button
                      key={key}
                      type="button"
                      title={GOAL_ICON_META[key].label}
                      onClick={() => setIcon(key)}
                      className={cn(
                        "grid size-8 place-items-center rounded-xl border-[0.5px] transition-colors",
                        active
                          ? "border-primary bg-primary/12 text-primary"
                          : "border-border bg-background/80 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Icon className="size-4" />
                    </button>
                  )
                })}
              </div>
            </Field>

            <Field>
              <FieldLabel>配色</FieldLabel>
              <div className="flex flex-wrap items-center gap-2">
                {(PASTEL_COLORS as PastelColor[]).map((swatch) => {
                  const selected = color === swatch
                  return (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={COLOR_META[swatch].label}
                      data-color={swatch}
                      onClick={() => setColor(swatch)}
                      className={cn(
                        "grid size-7 place-items-center rounded-full border-[0.5px] border-border [background:var(--swatch-fill)]",
                        selected && "ring-1 ring-foreground ring-offset-2 ring-offset-background"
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

            <Field
              orientation="horizontal"
              className="justify-between rounded-xl border-[0.5px] border-border/70 bg-muted/35 px-3 py-2"
            >
              <FieldLabel htmlFor="goal-show-cal" className="cursor-pointer">
                在日历视图展示打卡标记
              </FieldLabel>
              <Switch
                id="goal-show-cal"
                checked={showOnCalendar}
                onCheckedChange={(checked) => setShowOnCalendar(Boolean(checked))}
              />
            </Field>

            {formError && (
              <FieldError className="flex items-center gap-1.5">
                <Badge variant="destructive">请检查</Badge>
                <span>{formError}</span>
              </FieldError>
            )}
          </FieldGroup>

          <DialogFooter className="-mx-5 -mb-5 flex-row items-center justify-between gap-2 rounded-b-3xl border-t-[0.5px] bg-muted/40 px-5 py-3.5 sm:justify-between">
            {isEdit && editingGoal ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="rounded-full"
                onClick={() => onDelete(editingGoal.id)}
              >
                <Trash2Icon data-icon="inline-start" />
                删除
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
            )}
            <Button type="submit" size="sm" className="rounded-full px-5">
              <FlagIcon data-icon="inline-start" />
              {isEdit ? "保存目标" : "创建目标"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
