import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  ClockIcon,
  FlagIcon,
  Link2Icon,
  MapPinIcon,
  PlusIcon,
  SparklesIcon,
  TargetIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { goalActiveOn } from "@/data/goals.js"
import { entriesOnDate } from "@/data/repository.js"
import { getLunarOrHolidayLabel } from "@/lib/lunar"
import {
  dateKey,
  daySegment,
  displayDate,
  isMilestoneEntry,
  timeLabel,
} from "@/schedule.js"
import {
  KIND_META,
  type Goal,
  type GoalCheckIn,
  type ScheduleEntry,
} from "@/types"

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"]

interface CalendarCell {
  date: string
  dayNum: number
  inMonth: boolean
}

function buildMonthCells(year: number, month: number): CalendarCell[] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const startWeekday = first.getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const prevMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate()

  const cells: CalendarCell[] = []

  // Leading days from previous month
  const prevY = month === 1 ? year - 1 : year
  const prevM = month === 1 ? 12 : month - 1
  for (let i = startWeekday - 1; i >= 0; i--) {
    const d = prevMonthDays - i
    cells.push({
      date: `${String(prevY).padStart(4, "0")}-${String(prevM).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      dayNum: d,
      inMonth: false,
    })
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      date: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      dayNum: d,
      inMonth: true,
    })
  }

  // Trailing days to complete 42 cells (6 rows)
  const nextY = month === 12 ? year + 1 : year
  const nextM = month === 12 ? 1 : month + 1
  let nextD = 1
  while (cells.length < 42) {
    cells.push({
      date: `${String(nextY).padStart(4, "0")}-${String(nextM).padStart(2, "0")}-${String(nextD).padStart(2, "0")}`,
      dayNum: nextD,
      inMonth: false,
    })
    nextD++
  }

  return cells
}

function currentClockString(): string {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
}

interface CalendarViewProps {
  entries: ScheduleEntry[]
  goals: Goal[]
  checkIns: GoalCheckIn[]
  selectedDay: string
  expanded: boolean
  showLunar: boolean
  onSelectDay: (day: string) => void
  onExpandedChange: (expanded: boolean) => void
  onShowLunarChange: (show: boolean) => void
  onOpenDetail: (id: string) => void
  onToggleDone: (entry: ScheduleEntry) => void
  onQuickCheckIn: (goalId: string, date: string) => void
  onNewEntry: (date?: string) => void
}

export function CalendarView({
  entries,
  goals,
  checkIns,
  selectedDay,
  expanded,
  showLunar,
  onSelectDay,
  onExpandedChange,
  onShowLunarChange,
  onOpenDetail,
  onToggleDone,
  onQuickCheckIn,
  onNewEntry,
}: CalendarViewProps) {
  const today = dateKey()
  const refYear = today.slice(0, 4)
  const [viewYear, setViewYear] = useState(() => Number(selectedDay.slice(0, 4)))
  const [viewMonth, setViewMonth] = useState(() => Number(selectedDay.slice(5, 7)))
  const [nowClock, setNowClock] = useState(currentClockString)

  const dragStartY = useRef<number | null>(null)
  const [dragOffset, setDragOffset] = useState(0)

  // Keep month header synced when selectedDay jumps to another month
  useEffect(() => {
    const sy = Number(selectedDay.slice(0, 4))
    const sm = Number(selectedDay.slice(5, 7))
    if (sy && sm && (sy !== viewYear || sm !== viewMonth)) {
      setViewYear(sy)
      setViewMonth(sm)
    }
  }, [selectedDay])

  // Refresh current time indicator every minute
  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(currentClockString()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const cells = useMemo(() => buildMonthCells(viewYear, viewMonth), [viewYear, viewMonth])

  // Precompute per-day entries & check-ins for all 42 visible cells
  const cellData = useMemo(() => {
    const map = new Map<string, { items: ScheduleEntry[]; checkedGoals: Goal[] }>()
    const goalById = new Map(goals.map((g) => [g.id, g]))
    const checkInByDate = new Map<string, Goal[]>()
    for (const ci of checkIns) {
      const g = goalById.get(ci.goalId)
      if (!g || g.showOnCalendar === false) continue
      const arr = checkInByDate.get(ci.date) || []
      arr.push(g)
      checkInByDate.set(ci.date, arr)
    }
    for (const cell of cells) {
      const items = (entriesOnDate(entries, cell.date) as ScheduleEntry[]).sort((a, b) => {
        const sa = daySegment(a, cell.date)
        const sb = daySegment(b, cell.date)
        return Number(sb.allDay) - Number(sa.allDay) || sa.start.localeCompare(sb.start)
      })
      map.set(cell.date, {
        items,
        checkedGoals: checkInByDate.get(cell.date) || [],
      })
    }
    return map
  }, [cells, entries, goals, checkIns])

  const selectedEntries = useMemo(() => {
    const list = entriesOnDate(entries, selectedDay) as ScheduleEntry[]
    return [...list].sort((a, b) => {
      const sa = daySegment(a, selectedDay)
      const sb = daySegment(b, selectedDay)
      if (sa.allDay !== sb.allDay) return sa.allDay ? -1 : 1
      return sa.start.localeCompare(sb.start) || a.title.localeCompare(b.title)
    })
  }, [entries, selectedDay])

  const selectedDayGoals = useMemo(() => {
    const checkedSet = new Set(
      checkIns.filter((c) => c.date === selectedDay).map((c) => c.goalId)
    )
    return goals
      .filter((g) => goalActiveOn(g, selectedDay))
      .map((goal) => ({ goal, checked: checkedSet.has(goal.id) }))
  }, [goals, checkIns, selectedDay])

  const shiftMonth = (delta: number) => {
    const idx = viewYear * 12 + (viewMonth - 1) + delta
    const ny = Math.floor(idx / 12)
    const nm = (idx % 12) + 1
    if (ny >= 1 && ny <= 9999) {
      setViewYear(ny)
      setViewMonth(nm)
    }
  }

  const handleDragStart = (clientY: number) => {
    dragStartY.current = clientY
    setDragOffset(0)
  }

  const handleDragMove = (clientY: number) => {
    if (dragStartY.current === null) return
    const dy = clientY - dragStartY.current
    setDragOffset(Math.max(-80, Math.min(80, dy)))
  }

  const handleDragEnd = () => {
    if (dragStartY.current === null) return
    if (!expanded && dragOffset > 32) {
      onExpandedChange(true)
    } else if (expanded && dragOffset < -32) {
      onExpandedChange(false)
    }
    dragStartY.current = null
    setDragOffset(0)
  }

  const isSelectedToday = selectedDay === today
  const allDayEntries = selectedEntries.filter((e) => daySegment(e, selectedDay).allDay)
  const timedEntries = selectedEntries.filter((e) => !daySegment(e, selectedDay).allDay)

  // Find index in timedEntries where current time red line belongs
  const nowLineIndex = useMemo(() => {
    if (!isSelectedToday) return -1
    const idx = timedEntries.findIndex(
      (e) => daySegment(e, selectedDay).start > nowClock
    )
    return idx === -1 ? timedEntries.length : idx
  }, [isSelectedToday, timedEntries, selectedDay, nowClock])

  return (
    <section
      aria-label="日历视图"
      className="flex size-full flex-col overflow-hidden px-3 pt-[calc(4.1rem+env(safe-area-inset-top))] pb-[calc(5.6rem+env(safe-area-inset-bottom))] sm:px-5"
    >
      <div className="mx-auto flex size-full w-full max-w-5xl flex-col gap-2.5 overflow-hidden">
        {/* Month Header & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="上个月"
              onClick={() => shiftMonth(-1)}
              className="rounded-full"
            >
              <ChevronLeftIcon />
            </Button>
            <h1 className="min-w-28 text-center text-base font-bold tracking-tight tabular-nums">
              {viewYear}年{viewMonth}月
            </h1>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="下个月"
              onClick={() => shiftMonth(1)}
              className="rounded-full"
            >
              <ChevronRightIcon />
            </Button>
          </div>

          <div className="flex items-center gap-1.5">
            {(selectedDay !== today ||
              viewYear !== Number(today.slice(0, 4)) ||
              viewMonth !== Number(today.slice(5, 7))) && (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  onSelectDay(today)
                  setViewYear(Number(today.slice(0, 4)))
                  setViewMonth(Number(today.slice(5, 7)))
                }}
                className="rounded-full px-2.5 text-xs"
              >
                今
              </Button>
            )}
            <Button
              type="button"
              variant={showLunar ? "secondary" : "outline"}
              size="xs"
              onClick={() => onShowLunarChange(!showLunar)}
              className="rounded-full px-2.5 text-xs"
            >
              农历
            </Button>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onExpandedChange(!expanded)}
              className="rounded-full px-2.5 text-xs"
            >
              {expanded ? (
                <>
                  <ChevronUpIcon className="size-3.5" />
                  收起分屏
                </>
              ) : (
                <>
                  <ChevronDownIcon className="size-3.5" />
                  展开月历
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Upper Pane: Month Grid (Compact Dots OR Full-Screen Card Flow) */}
        <div
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return
            handleDragStart(e.clientY)
          }}
          onPointerMove={(e) => handleDragMove(e.clientY)}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          className={cn(
            "glass-panel-surface flex flex-col overflow-hidden rounded-3xl transition-all duration-300",
            expanded ? "flex-1" : "shrink-0"
          )}
        >
          {/* Weekday header */}
          <div className="grid grid-cols-7 border-b-[0.5px] bg-muted/25 px-2 py-1.5 text-center text-[11px] font-semibold text-muted-foreground">
            {WEEKDAYS.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>

          {/* 6x7 Month Grid */}
          <div
            className={cn(
              "grid grid-cols-7 px-1.5 py-1.5",
              expanded ? "flex-1 auto-rows-fr gap-1 overflow-y-auto" : "gap-y-0.5"
            )}
          >
            {cells.map((cell) => {
              const isSelected = cell.date === selectedDay
              const isToday = cell.date === today
              const info = cellData.get(cell.date)
              const items = info?.items || []
              const checkedGoals = info?.checkedGoals || []
              const lunar = showLunar ? getLunarOrHolidayLabel(cell.date) : ""

              if (!expanded) {
                // Compact Split State: Colored Dots
                const dots = items.slice(0, 3)
                const hasMore = items.length > 3
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => onSelectDay(cell.date)}
                    aria-pressed={isSelected}
                    aria-label={`${cell.date}，${items.length} 项安排`}
                    className={cn(
                      "flex flex-col items-center justify-start gap-0.5 rounded-2xl py-1 transition-colors",
                      !cell.inMonth && "opacity-35",
                      isSelected
                        ? "bg-primary/10"
                        : "hover:bg-foreground/5"
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-7 place-items-center rounded-full text-xs font-semibold tabular-nums",
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : isToday
                            ? "ring-1 ring-primary text-primary"
                            : "text-foreground"
                      )}
                    >
                      {cell.dayNum}
                    </span>
                    {lunar && (
                      <span className="max-w-full truncate text-[9px] leading-none text-muted-foreground">
                        {lunar}
                      </span>
                    )}
                    <span className="flex h-2 items-center gap-0.5">
                      {dots.map((item) => (
                        <span
                          key={item.id}
                          data-color={item.color || "purple"}
                          className="size-1.5 rounded-full [background:var(--swatch-fill)]"
                        />
                      ))}
                      {hasMore && (
                        <span className="size-1.5 rounded-full bg-muted-foreground/50" />
                      )}
                      {checkedGoals.length > 0 && dots.length === 0 && (
                        <span className="size-1.5 rounded-full bg-primary/70" />
                      )}
                    </span>
                  </button>
                )
              }

              // Expanded Full-Screen State: Rounded Text Pills
              const maxPills = 3
              const pillItems = items.slice(0, maxPills)
              const overflowCount = Math.max(0, items.length - maxPills)
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => {
                    onSelectDay(cell.date)
                    onExpandedChange(false)
                  }}
                  aria-label={`${cell.date}，${items.length} 项安排`}
                  className={cn(
                    "flex min-h-20 flex-col items-stretch justify-start gap-1 overflow-hidden rounded-xl border-[0.5px] border-border/50 bg-background/55 p-1 text-left transition-colors hover:border-primary/40 hover:bg-accent/35",
                    !cell.inMonth && "opacity-40",
                    isSelected && "border-primary/60 bg-primary/6"
                  )}
                >
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <span
                      className={cn(
                        "grid size-5.5 shrink-0 place-items-center rounded-full text-[11px] font-bold tabular-nums",
                        isSelected
                          ? "bg-primary text-primary-foreground"
                          : isToday
                            ? "ring-1 ring-primary text-primary"
                            : "text-foreground"
                      )}
                    >
                      {cell.dayNum}
                    </span>
                    {lunar && (
                      <span className="truncate text-[10px] text-muted-foreground">
                        {lunar}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-0.5 overflow-hidden">
                    {pillItems.map((item) => {
                      const foreign = Boolean(item.ownerId && item.ownerId !== "self")
                      return (
                        <span
                          key={item.id}
                          data-color={item.color || "purple"}
                          className={cn(
                            "truncate rounded-md px-1.5 py-0.5 text-[10px] leading-tight font-semibold [background:var(--card-bg)] text-(--card-ink)",
                            foreign && "border-[0.5px] border-dashed border-(--card-border)",
                            item.done && "line-through opacity-55"
                          )}
                        >
                          {foreign && item.ownerAvatar ? `${item.ownerAvatar}·` : ""}
                          {item.title}
                        </span>
                      )
                    })}
                    {checkedGoals.slice(0, 1).map((g) => (
                      <span
                        key={g.id}
                        data-color={g.color || "green"}
                        className="truncate rounded-md border-[0.5px] border-(--card-border) px-1.5 py-0.5 text-[10px] leading-tight font-semibold text-(--card-accent)"
                      >
                        ✓ {g.title}
                      </span>
                    ))}
                    {overflowCount > 0 && (
                      <span className="px-1 text-[10px] font-semibold text-muted-foreground tabular-nums">
                        +{overflowCount}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Interactive Drag Handle */}
          <button
            type="button"
            aria-label={expanded ? "上拉收起月历" : "下拉展开整月视图"}
            onPointerDown={(e) => {
              e.stopPropagation()
              handleDragStart(e.clientY)
            }}
            onClick={() => onExpandedChange(!expanded)}
            className="flex h-6 w-full cursor-ns-resize items-center justify-center border-t-[0.5px] border-border/50 bg-muted/20 hover:bg-muted/40"
          >
            <span className="h-1 w-10 rounded-full bg-muted-foreground/35" />
          </button>
        </div>

        {/* Lower Pane: Selected Day Timeline (visible in Compact Split State) */}
        {!expanded && (
          <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
            <div className="flex items-center justify-between px-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold tracking-tight text-foreground">
                  {isSelectedToday
                    ? `今天 · ${displayDate(selectedDay, false, refYear)}`
                    : displayDate(selectedDay, true, refYear)}
                </h2>
                <Badge variant="secondary" className="tabular-nums">
                  {selectedEntries.length} 项
                </Badge>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => onNewEntry(selectedDay)}
                className="rounded-full px-2.5 text-xs"
              >
                <PlusIcon className="size-3.5" />
                添一条
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain pr-0.5 pb-2">
              <div className="flex flex-col gap-2">
                {/* Active Goals Quick Check-in Strip for Selected Day */}
                {selectedDayGoals.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border-[0.5px] border-border/60 bg-muted/25 px-3 py-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                      <TargetIcon className="size-3.5 text-primary" />
                      目标打卡
                    </span>
                    {selectedDayGoals.map(({ goal, checked }) => (
                      <button
                        key={goal.id}
                        type="button"
                        data-color={goal.color || "purple"}
                        onClick={() => onQuickCheckIn(goal.id, selectedDay)}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border-[0.5px] px-2.5 py-1 text-xs font-semibold transition-colors",
                          checked
                            ? "border-(--card-accent) [background:var(--card-bg)] text-(--card-accent)"
                            : "border-border bg-background/90 text-foreground hover:border-primary/50"
                        )}
                      >
                        <CheckCircle2Icon
                          className={cn(
                            "size-3.5",
                            checked ? "text-(--card-accent)" : "opacity-40"
                          )}
                        />
                        <span>{goal.title}</span>
                      </button>
                    ))}
                  </div>
                )}

                {selectedEntries.length === 0 ? (
                  <Empty className="glass-pill-surface rounded-2xl border-[0.5px] py-8">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <SparklesIcon />
                      </EmptyMedia>
                      <EmptyTitle>这一天还没有安排</EmptyTitle>
                    </EmptyHeader>
                    <EmptyContent>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onNewEntry(selectedDay)}
                      >
                        <PlusIcon data-icon="inline-start" />
                        新建安排
                      </Button>
                    </EmptyContent>
                  </Empty>
                ) : (
                  <>
                    {/* All-Day Entries */}
                    {allDayEntries.map((entry) => (
                      <TimelineEntryRow
                        key={entry.id}
                        entry={entry}
                        allEntries={entries}
                        selectedDay={selectedDay}
                        onOpenDetail={onOpenDetail}
                        onToggleDone={onToggleDone}
                      />
                    ))}

                    {/* Timed Entries with Current-Time Red Line Indicator */}
                    {timedEntries.map((entry, idx) => (
                      <div key={entry.id} className="flex flex-col gap-2">
                        {isSelectedToday && nowLineIndex === idx && (
                          <CurrentTimeLine clock={nowClock} />
                        )}
                        <TimelineEntryRow
                          entry={entry}
                          allEntries={entries}
                          selectedDay={selectedDay}
                          onOpenDetail={onOpenDetail}
                          onToggleDone={onToggleDone}
                        />
                      </div>
                    ))}
                    {isSelectedToday &&
                      timedEntries.length > 0 &&
                      nowLineIndex === timedEntries.length && (
                        <CurrentTimeLine clock={nowClock} />
                      )}
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function CurrentTimeLine({ clock }: { clock: string }) {
  return (
    <div
      aria-label={`当前时刻 ${clock}`}
      className="flex items-center gap-2 px-1 py-0.5"
    >
      <span className="rounded-full bg-red-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
        {clock}
      </span>
      <span className="size-2 shrink-0 rounded-full bg-red-500" />
      <span className="h-[1.5px] flex-1 bg-red-500/80" />
    </div>
  )
}

function TimelineEntryRow({
  entry,
  allEntries,
  selectedDay,
  onOpenDetail,
  onToggleDone,
}: {
  entry: ScheduleEntry
  allEntries: ScheduleEntry[]
  selectedDay: string
  onOpenDetail: (id: string) => void
  onToggleDone: (entry: ScheduleEntry) => void
}) {
  const seg = daySegment(entry, selectedDay)
  const milestone = isMilestoneEntry(entry)
  const isForeign = Boolean(entry.readOnly || (entry.ownerId && entry.ownerId !== "self"))
  const parent =
    entry.kind === "task" && entry.linkId
      ? allEntries.find((item) => item.id === entry.linkId)
      : null

  return (
    <article
      data-color={entry.color || "purple"}
      className={cn(
        "pastel-glass-card relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5",
        isForeign && "border-dashed opacity-90",
        entry.done && "opacity-60"
      )}
    >
      {/* Left time column */}
      <div className="flex w-13 shrink-0 flex-col items-end text-[11px] font-semibold text-(--card-ink)/75 tabular-nums">
        {seg.allDay ? (
          <span>全天</span>
        ) : (
          <>
            <span>{seg.start}</span>
            {seg.end && <span className="opacity-65">{seg.end}</span>}
          </>
        )}
      </div>

      {/* Accent vertical bar */}
      <span
        aria-hidden="true"
        className="h-9 w-1 shrink-0 rounded-full [background:var(--swatch-fill)]"
      />

      {/* Main content */}
      <button
        type="button"
        onClick={() => onOpenDetail(entry.id)}
        className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left outline-none"
      >
        <div className="flex w-full items-center gap-1.5">
          <span
            className={cn(
              "truncate text-sm font-semibold text-(--card-ink)",
              entry.done && "line-through"
            )}
          >
            {entry.title}
          </span>
          {milestone && (
            <FlagIcon className="size-3.5 shrink-0 text-(--card-accent)" />
          )}
          {isForeign && entry.ownerName && (
            <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-1.5 py-0.5 text-[10px] font-bold text-muted-foreground">
              <span>{entry.ownerAvatar || entry.ownerName.slice(0, 1)}</span>
              <span>{entry.ownerName}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-(--card-ink)/75">
          <span>{KIND_META[entry.kind].shortLabel}</span>
          <span>· {entry.category}</span>
          {entry.location && (
            <span className="inline-flex items-center gap-0.5">
              <MapPinIcon className="size-3" />
              {entry.location}
            </span>
          )}
          {parent && (
            <span className="inline-flex items-center gap-0.5 font-medium text-(--card-accent)">
              <Link2Icon className="size-3" />
              {parent.title}
            </span>
          )}
          {entry.kind === "notice" && !seg.allDay && (
            <span className="inline-flex items-center gap-0.5">
              <ClockIcon className="size-3" />
              {timeLabel(entry)}
            </span>
          )}
        </div>
      </button>

      {/* Checkbox for tasks/events (hidden for notices & foreign read-only entries) */}
      {entry.kind !== "notice" && !isForeign && (
        <Checkbox
          checked={entry.done}
          onCheckedChange={() => onToggleDone(entry)}
          aria-label={`${entry.done ? "取消完成" : "标记完成"} ${entry.title}`}
          className="size-5 shrink-0 rounded-full border-(--card-accent)/60 bg-card data-checked:border-(--card-accent) data-checked:bg-(--card-accent) data-checked:text-(--solid-ink)"
        />
      )}
    </article>
  )
}
