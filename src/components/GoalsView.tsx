import { useMemo, useState } from "react"
import { cn } from "cn"
import {
  AwardIcon,
  CalendarPlusIcon,
  CheckCircle2Icon,
  FlameIcon,
  Link2Icon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  TargetIcon,
  TrophyIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import {
  computeGoalStats,
  formatDuration,
  recentDays,
  ruleLabel,
} from "@/data/goals.js"
import { dateKey, displayDate } from "@/schedule.js"
import {
  GOAL_ICON_META,
  type Goal,
  type GoalCheckIn,
  type ScheduleEntry,
} from "@/types"

interface GoalsViewProps {
  goals: Goal[]
  checkIns: GoalCheckIn[]
  allEntries: ScheduleEntry[]
  onNewGoal: () => void
  onEditGoal: (goal: Goal) => void
  onToggleCheckIn: (goalId: string, date: string, note?: string, value?: number) => void
  onRestartGoal: (goalId: string) => void
}

export function GoalsView({
  goals,
  checkIns,
  allEntries,
  onNewGoal,
  onEditGoal,
  onToggleCheckIn,
  onRestartGoal,
}: GoalsViewProps) {
  const today = dateKey()
  const refYear = today.slice(0, 4)
  const heatmapDays = useMemo(() => recentDays(today, 28), [today])

  const [checkInDialogGoal, setCheckInDialogGoal] = useState<Goal | null>(null)
  const [checkInDate, setCheckInDate] = useState(today)
  const [checkInNote, setCheckInNote] = useState("")
  const [checkInValue, setCheckInValue] = useState("")

  const entryById = useMemo(
    () => new Map(allEntries.map((e) => [e.id, e])),
    [allEntries]
  )

  const activeGoals = goals.filter((g) => g.status === "active")
  const completedGoals = goals.filter((g) => g.status === "completed")

  const todayCheckedCount = activeGoals.filter(
    (g) => computeGoalStats(g, checkIns, today).checkedToday
  ).length

  const openDetailedCheckIn = (goal: Goal, date = today) => {
    const existing = checkIns.find((c) => c.goalId === goal.id && c.date === date)
    setCheckInDialogGoal(goal)
    setCheckInDate(date)
    setCheckInNote(existing?.note || "")
    setCheckInValue(
      existing?.value !== undefined
        ? String(existing.value)
        : goal.ruleType === "total_duration"
          ? "30"
          : ""
    )
  }

  return (
    <section
      aria-label="目标与打卡"
      className="size-full overflow-y-auto overscroll-contain px-4 pt-[calc(4.4rem+env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-5">
        {/* Overview Dashboard Banner */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="glass-panel-surface flex flex-col gap-1 rounded-2xl p-3.5">
            <span className="text-xs font-medium text-muted-foreground">进行中</span>
            <span className="text-xl font-bold tracking-tight tabular-nums">
              {activeGoals.length}
            </span>
          </div>
          <div className="glass-panel-surface flex flex-col gap-1 rounded-2xl p-3.5">
            <span className="text-xs font-medium text-muted-foreground">今日已打卡</span>
            <span className="text-xl font-bold tracking-tight text-primary tabular-nums">
              {todayCheckedCount}
              <span className="ml-0.5 text-xs font-medium text-muted-foreground">
                /{activeGoals.length}
              </span>
            </span>
          </div>
          <div className="glass-panel-surface flex flex-col gap-1 rounded-2xl p-3.5">
            <span className="text-xs font-medium text-muted-foreground">已达成</span>
            <span className="inline-flex items-center gap-1 text-xl font-bold tracking-tight tabular-nums">
              <TrophyIcon className="size-4 text-amber-500" />
              {completedGoals.length}
            </span>
          </div>
        </div>

        {/* Active Goals Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-bold tracking-tight text-foreground">
            正在推进的目标
          </h1>
          <Button size="sm" onClick={onNewGoal} className="rounded-full px-3.5">
            <PlusIcon data-icon="inline-start" />
            新建目标
          </Button>
        </div>

        {activeGoals.length === 0 && completedGoals.length === 0 ? (
          <Empty className="glass-pill-surface rounded-3xl border-[0.5px] py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TargetIcon />
              </EmptyMedia>
              <EmptyTitle>还没有设定目标</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <p className="mb-2 text-xs text-muted-foreground">
                创建一个备考或习惯目标，支持总次数、总时长与每周频次统计。
              </p>
              <Button size="sm" onClick={onNewGoal}>
                <PlusIcon data-icon="inline-start" />
                创建第一个目标
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
            {activeGoals.map((goal) => {
              const stats = computeGoalStats(goal, checkIns, today)
              const Icon = GOAL_ICON_META[goal.icon || "target"].icon
              const linked = goal.linkedEntryId
                ? entryById.get(goal.linkedEntryId)
                : null
              const dateSet = new Set(stats.dates)

              return (
                <Card
                  key={goal.id}
                  data-color={goal.color || "purple"}
                  className="pastel-glass-card rounded-3xl ring-0"
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-2xl bg-card text-(--card-accent)">
                          <Icon className="size-4.5" />
                        </span>
                        <div className="min-w-0">
                          <CardTitle className="truncate text-sm font-bold text-(--card-ink)">
                            {goal.title}
                          </CardTitle>
                          <CardDescription className="text-xs text-(--card-ink)/75">
                            {ruleLabel(goal)}
                          </CardDescription>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="编辑目标"
                        onClick={() => onEditGoal(goal)}
                        className="rounded-full text-(--card-ink)/70 hover:bg-card"
                      >
                        <PencilIcon />
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <Badge variant="secondary" className="bg-card text-(--card-ink)">
                        {goal.category}
                      </Badge>
                      {linked && (
                        <Badge variant="outline" className="border-border bg-card text-(--card-accent)">
                          <Link2Icon data-icon="inline-start" />
                          {linked.title}
                        </Badge>
                      )}
                      {goal.deadlineDate && (
                        <Badge variant="outline" className="border-border bg-card text-(--card-ink)/80 tabular-nums">
                          截至 {displayDate(goal.deadlineDate, false, refYear)}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="flex flex-col gap-3">
                    {/* Progress Bar */}
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold text-(--card-ink)">
                        <span className="tabular-nums">
                          {goal.ruleType === "total_duration"
                            ? `${formatDuration(stats.achievedValue)} / ${formatDuration(goal.targetValue)}`
                            : `${stats.achievedValue} / ${goal.targetValue} ${stats.unit}`}
                        </span>
                        <span className="text-(--card-accent) tabular-nums">
                          {stats.percent}%
                        </span>
                      </div>
                      <Progress
                        value={stats.percent}
                        className="**:data-[slot=progress-track]:h-2 **:data-[slot=progress-track]:bg-card **:data-[slot=progress-indicator]:bg-(--card-accent)"
                      />
                    </div>

                    {/* Key Metrics Row */}
                    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-card/75 px-3 py-2 text-center">
                      {goal.ruleType === "total_duration" ? (
                        <>
                          <div className="flex flex-col">
                            <span className="text-[11px] text-muted-foreground">累计时长</span>
                            <span className="text-sm font-bold text-foreground tabular-nums">
                              {formatDuration(stats.valueSum)}
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[11px] text-muted-foreground">打卡次数</span>
                            <span className="text-sm font-bold text-foreground tabular-nums">
                              {stats.total} 次
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[11px] text-muted-foreground">当前连续</span>
                            <span className="inline-flex items-center justify-center gap-0.5 text-sm font-bold text-foreground tabular-nums">
                              <FlameIcon className="size-3.5 text-orange-500" />
                              {stats.currentStreak} 天
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex flex-col">
                            <span className="text-[11px] text-muted-foreground">累计打卡</span>
                            <span className="text-sm font-bold text-foreground tabular-nums">
                              {stats.total} 次
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[11px] text-muted-foreground">当前连续</span>
                            <span className="inline-flex items-center justify-center gap-0.5 text-sm font-bold text-foreground tabular-nums">
                              <FlameIcon className="size-3.5 text-orange-500" />
                              {stats.currentStreak} 天
                            </span>
                          </div>
                          <div className="flex flex-col">
                            <span className="text-[11px] text-muted-foreground">最长连续</span>
                            <span className="text-sm font-bold text-foreground tabular-nums">
                              {stats.longestStreak} 天
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    {/* 28-Day Check-In Heatmap (clickable for retroactive check-in) */}
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-[11px] text-(--card-ink)/70">
                        <span>近 28 天记录</span>
                        <span>点击格子可补卡 / 撤销</span>
                      </div>
                      <div className="grid grid-cols-14 gap-1">
                        {heatmapDays.map((day) => {
                          const done = dateSet.has(day)
                          const isFuture = day > today
                          return (
                            <button
                              key={day}
                              type="button"
                              disabled={isFuture}
                              title={`${day}${done ? "（已打卡）" : "（未打卡）"}`}
                              onClick={() => onToggleCheckIn(goal.id, day)}
                              className={cn(
                                "h-4 rounded-sm border-[0.5px] transition-all",
                                done
                                  ? "border-(--card-accent) [background:var(--swatch-fill)]"
                                  : "border-(--card-border)/60 bg-card/65 hover:border-(--card-accent)",
                                day === today && "ring-1 ring-foreground/50"
                              )}
                            />
                          )
                        })}
                      </div>
                    </div>

                    {/* Actions: One-Click Check-in + Detailed/Retroactive Check-in */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={stats.checkedToday ? "outline" : "default"}
                        onClick={() => {
                          if (goal.ruleType === "total_duration" && !stats.checkedToday) {
                            openDetailedCheckIn(goal, today)
                          } else {
                            onToggleCheckIn(goal.id, today)
                          }
                        }}
                        className="flex-1 rounded-full"
                      >
                        <CheckCircle2Icon data-icon="inline-start" />
                        {stats.checkedToday
                          ? "今日已打卡（点击撤销）"
                          : goal.ruleType === "total_duration"
                            ? "记录今日时长"
                            : "今日一键打卡"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openDetailedCheckIn(goal, today)}
                        className="rounded-full bg-card/85 px-3"
                      >
                        <CalendarPlusIcon data-icon="inline-start" />
                        补卡/备注
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}

        {/* Completed Goals Archive Section */}
        {completedGoals.length > 0 && (
          <div className="flex flex-col gap-3 pt-2">
            <div className="flex items-center gap-2">
              <AwardIcon className="size-4 text-amber-500" />
              <h2 className="text-sm font-bold tracking-tight text-foreground">
                已达成战绩
              </h2>
              <Badge variant="secondary" className="tabular-nums">
                {completedGoals.length}
              </Badge>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {completedGoals.map((goal) => {
                const stats = computeGoalStats(goal, checkIns, today)
                const Icon = GOAL_ICON_META[goal.icon || "target"].icon
                const completedDay = goal.completedAt
                  ? goal.completedAt.slice(0, 10)
                  : ""
                return (
                  <Card
                    key={goal.id}
                    size="sm"
                    data-color={goal.color || "green"}
                    className="pastel-glass-card rounded-2xl ring-0"
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <Badge className="bg-(--card-accent) text-(--solid-ink)">
                          <TrophyIcon data-icon="inline-start" />
                          已达成
                        </Badge>
                        {completedDay && (
                          <span className="text-[11px] font-medium text-(--card-ink)/70 tabular-nums">
                            {displayDate(completedDay, false, refYear)}
                          </span>
                        )}
                      </div>
                      <CardTitle className="flex items-center gap-1.5 pt-1 text-sm font-bold text-(--card-ink)">
                        <Icon className="size-4 text-(--card-accent)" />
                        <span className="truncate">{goal.title}</span>
                      </CardTitle>
                      <CardDescription className="text-xs text-(--card-ink)/75">
                        {goal.ruleType === "total_duration"
                          ? `${ruleLabel(goal)} · 累计 ${formatDuration(stats.valueSum)}（${stats.total} 次）`
                          : `${ruleLabel(goal)} · 累计 ${stats.total} 次 · 最长连续 ${stats.longestStreak} 天`}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex items-center justify-between gap-2 pt-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => onRestartGoal(goal.id)}
                        className="rounded-full bg-card/80"
                      >
                        <RotateCcwIcon data-icon="inline-start" />
                        重启新周期
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => onEditGoal(goal)}
                        className="rounded-full"
                      >
                        管理
                      </Button>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Retroactive / Detailed Check-in Dialog */}
      <Dialog
        open={Boolean(checkInDialogGoal)}
        onOpenChange={(open) => {
          if (!open) setCheckInDialogGoal(null)
        }}
      >
        <DialogContent className="glass-panel-surface rounded-3xl p-5 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm font-bold">
              打卡记录 · {checkInDialogGoal?.title}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="ci-date">打卡日期（可补卡）</FieldLabel>
              <Input
                id="ci-date"
                type="date"
                max={today}
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="bg-background/80 tabular-nums"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="ci-value">
                {checkInDialogGoal?.ruleType === "total_duration"
                  ? "本次投入时长（分钟）"
                  : "量化数值（选填，如分钟/题数）"}
              </FieldLabel>
              <Input
                id="ci-value"
                type="number"
                min={0}
                value={checkInValue}
                onChange={(e) => setCheckInValue(e.target.value)}
                placeholder="例如：45"
                className="bg-background/80 tabular-nums"
              />
              {checkInDialogGoal?.ruleType === "total_duration" && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {[15, 30, 45, 60, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setCheckInValue(String(mins))}
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors",
                        checkInValue === String(mins)
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {mins}分
                    </button>
                  ))}
                </div>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="ci-note">打卡备注（选填）</FieldLabel>
              <Input
                id="ci-note"
                value={checkInNote}
                onChange={(e) => setCheckInNote(e.target.value)}
                maxLength={120}
                placeholder="例如：完成 2024 年 6 月真题阅读"
                className="bg-background/80"
              />
            </Field>
          </div>
          <DialogFooter className="-mx-5 -mb-5 flex-row justify-end gap-2 rounded-b-3xl border-t-[0.5px] bg-muted/40 px-5 py-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() => setCheckInDialogGoal(null)}
            >
              取消
            </Button>
            <Button
              type="button"
              size="sm"
              className="rounded-full px-5"
              onClick={() => {
                if (!checkInDialogGoal || !checkInDate) return
                const parsedVal = checkInValue.trim() ? Number(checkInValue) : undefined
                onToggleCheckIn(
                  checkInDialogGoal.id,
                  checkInDate,
                  checkInNote.trim(),
                  Number.isFinite(parsedVal) ? parsedVal : undefined
                )
                setCheckInDialogGoal(null)
              }}
            >
              保存打卡
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
