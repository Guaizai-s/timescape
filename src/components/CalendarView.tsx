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
  SparklesIcon,
} from "lucide-react"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { goalActiveOn } from "@/data/goals.js"
import { entriesOnDate } from "@/data/repository.js"
import { getLunarOrHolidayLabel } from "@/lib/lunar"
import {
  addDays,
  dateKey,
  daySegment,
  displayDate,
  isDateKey,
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

function sundayOfWeek(key: string): string {
  const [y, m, d] = key.split("-").map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sun
  return addDays(key, -weekday)
}

function buildWeekCells(selectedDay: string, activeMonth: number): CalendarCell[] {
  const start = sundayOfWeek(selectedDay)
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i)
    return {
      date,
      dayNum: Number(date.slice(8, 10)),
      inMonth: Number(date.slice(5, 7)) === activeMonth,
    }
  })
}

function buildMonthCells(year: number, month: number): CalendarCell[] {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const startWeekday = first.getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const prevMonthDays = new Date(Date.UTC(year, month - 1, 0)).getUTCDate()
  const totalCells = Math.ceil((startWeekday + daysInMonth) / 7) * 7

  const cells: CalendarCell[] = []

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

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      date: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      dayNum: d,
      inMonth: true,
    })
  }

  const nextY = month === 12 ? year + 1 : year
  const nextM = month === 12 ? 1 : month + 1
  let nextD = 1
  while (cells.length < totalCells) {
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
}: CalendarViewProps) {
  const today = dateKey()
  const refYear = today.slice(0, 4)
  const [viewYear, viewMonth, viewDay] = selectedDay.split("-").map(Number)
  const [nowClock, setNowClock] = useState(currentClockString)
  const monthGridRef = useRef<HTMLDivElement>(null)
  const [monthGridHeight, setMonthGridHeight] = useState(0)

  // Gesture state for pull-down / pull-up and horizontal swipe
  const gestureRef = useRef<{
    startX: number
    startY: number
    axis: "none" | "x" | "y"
    pointerId: number
  } | null>(null)
  const suppressClickRef = useRef(false)
  const [dragOffsetY, setDragOffsetY] = useState(0)

  useEffect(() => {
    const grid = monthGridRef.current
    if (!expanded || !grid) return
    const observer = new ResizeObserver(([entry]) => setMonthGridHeight(entry.contentRect.height))
    observer.observe(grid)
    return () => observer.disconnect()
  }, [expanded])

  useEffect(() => {
    const timer = window.setInterval(() => setNowClock(currentClockString()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const cells = useMemo(
    () =>
      expanded
        ? buildMonthCells(viewYear, viewMonth)
        : buildWeekCells(selectedDay, viewMonth),
    [expanded, viewYear, viewMonth, selectedDay]
  )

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
    if (selectedDay > today) return []
    const checkedSet = new Set(
      checkIns.filter((c) => c.date === selectedDay).map((c) => c.goalId)
    )
    return goals
      .filter((g) => g.showOnCalendar !== false && goalActiveOn(g, selectedDay))
      .map((goal) => ({ goal, checked: checkedSet.has(goal.id) }))
  }, [goals, checkIns, selectedDay, today])

  const shiftMonth = (delta: number) => {
    const idx = viewYear * 12 + (viewMonth - 1) + delta
    const ny = Math.floor(idx / 12)
    const nm = (idx % 12) + 1
    if (ny >= 1 && ny <= 9999) {
      const day = Math.min(viewDay, new Date(Date.UTC(ny, nm, 0)).getUTCDate())
      onSelectDay(`${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(day).padStart(2, "0")}`)
    }
  }

  const shiftWeek = (deltaWeeks: number) => {
    const next = addDays(selectedDay, deltaWeeks * 7)
    if (isDateKey(next)) onSelectDay(next)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return
    gestureRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      axis: "none",
      pointerId: e.pointerId,
    }
    // Capture on the original target so a tap on a date still clicks that date.
    if (e.target instanceof Element) e.target.setPointerCapture(e.pointerId)
    suppressClickRef.current = false
    setDragOffsetY(0)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current
    if (g?.pointerId !== e.pointerId) return
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY

    if (g.axis === "none") {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        g.axis = "y"
      } else if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) {
        g.axis = "x"
      }
    }

    if (g.axis === "y") {
      setDragOffsetY(Math.max(-64, Math.min(64, dy)))
    }
  }

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current
    if (g?.pointerId !== e.pointerId) return
    const dx = e.clientX - g.startX
    const dy = e.clientY - g.startY

    if (g.axis !== "none") {
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 60)

      if (g.axis === "y") {
        if (!expanded && dy > 28) onExpandedChange(true)
        else if (expanded && dy < -28) onExpandedChange(false)
      } else if (g.axis === "x") {
        if (Math.abs(dx) > 40) {
          if (expanded) shiftMonth(dx < 0 ? 1 : -1)
          else shiftWeek(dx < 0 ? 1 : -1)
        }
      }
    }

    gestureRef.current = null
    setDragOffsetY(0)
  }

  const cancelGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gestureRef.current?.pointerId !== e.pointerId) return
    gestureRef.current = null
    setDragOffsetY(0)
  }

  const isSelectedToday = selectedDay === today
  const allDayEntries = selectedEntries.filter((e) => daySegment(e, selectedDay).allDay)
  const timedEntries = selectedEntries.filter((e) => !daySegment(e, selectedDay).allDay)

  const nowLineIndex = useMemo(() => {
    if (!isSelectedToday) return -1
    const idx = timedEntries.findIndex(
      (e) => daySegment(e, selectedDay).start > nowClock
    )
    return idx === -1 ? timedEntries.length : idx
  }, [isSelectedToday, timedEntries, selectedDay, nowClock])

  const rowCount = Math.ceil(cells.length / 7)
  // A pill is 14px tall with a 2px gap. Reserve the date, lunar label and cell padding first.
  const pillSpace = monthGridHeight / rowCount - (showLunar ? 41 : 27)
  const maxPills = Math.max(0, Math.min(rowCount <= 5 ? 4 : 3, Math.floor((pillSpace + 2) / 16)))

  return (
    <section
      aria-label="日历视图"
      className="flex size-full flex-col overflow-hidden px-2.5 pt-[calc(4.1rem+env(safe-area-inset-top))] pb-[calc(5.6rem+env(safe-area-inset-bottom))] sm:px-5"
    >
      <div className="mx-auto flex size-full w-full max-w-5xl flex-col gap-2.5 overflow-hidden">
        {/* Single-Row Clean Month Header */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={expanded ? "上个月" : "上一周"}
              onClick={() => (expanded ? shiftMonth(-1) : shiftWeek(-1))}
              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            >
              <ChevronLeftIcon className="size-4" />
            </button>
            <h1 className="min-w-24 text-center text-base font-bold tracking-tight tabular-nums">
              {viewYear}年{viewMonth}月
            </h1>
            <button
              type="button"
              aria-label={expanded ? "下个月" : "下一周"}
              onClick={() => (expanded ? shiftMonth(1) : shiftWeek(1))}
              className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            >
              <ChevronRightIcon className="size-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {selectedDay !== today && (
              <button
                type="button"
                aria-label="回到今天"
                onClick={() => onSelectDay(today)}
                className="h-7 rounded-full border-[0.5px] border-border bg-background/80 px-2.5 text-xs font-semibold text-foreground hover:bg-muted"
              >
                今
              </button>
            )}
            <button
              type="button"
              aria-pressed={showLunar}
              onClick={() => onShowLunarChange(!showLunar)}
              className={cn(
                "h-7 rounded-full border-[0.5px] px-2.5 text-xs font-semibold transition-colors",
                showLunar
                  ? "border-primary/40 bg-primary/12 text-primary"
                  : "border-border bg-background/80 text-muted-foreground hover:text-foreground"
              )}
            >
              农历
            </button>
          </div>
        </div>

        {/* Pull-Down Expandable Calendar Container (Single-Row Week <-> Full-Month Events) */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={cancelGesture}
          onLostPointerCapture={cancelGesture}
          style={{
            transform: dragOffsetY ? `translateY(${dragOffsetY * 0.18}px)` : undefined,
          }}
          className={cn(
            "glass-panel-surface flex touch-none select-none flex-col overflow-hidden rounded-3xl transition-[flex-grow,transform] duration-200",
            expanded ? "flex-1" : "shrink-0"
          )}
        >
          {/* Weekday Header */}
          <div className="grid grid-cols-7 px-1 pt-2 pb-1.5 text-center text-[11px] font-semibold text-muted-foreground">
            {WEEKDAYS.map((wd) => (
              <span key={wd}>{wd}</span>
            ))}
          </div>

          {/* Dates Grid: Single-Row Week (default) OR Borderless Full-Month with Event Pills */}
          <div
            id="calendar-dates"
            ref={monthGridRef}
            className={cn(
              "grid grid-cols-7 px-1",
              expanded ? "flex-1 overflow-hidden" : "pb-1"
            )}
            style={
              expanded
                ? { gridTemplateRows: `repeat(${rowCount}, minmax(0, 1fr))` }
                : undefined
            }
          >
            {cells.map((cell, idx) => {
              const isSelected = cell.date === selectedDay
              const isToday = cell.date === today
              const info = cellData.get(cell.date)
              const items = info?.items || []
              const checkedGoals = info?.checkedGoals || []
              const lunar = showLunar ? getLunarOrHolidayLabel(cell.date) : ""

              if (!expanded) {
                // Default Compact State: Single-Row Week Strip
                const hasItems = items.length > 0 || checkedGoals.length > 0
                return (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => {
                      if (suppressClickRef.current) return
                      onSelectDay(cell.date)
                    }}
                    aria-pressed={isSelected}
                    aria-label={cell.date}
                    className={cn(
                      "flex flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition-colors",
                      !cell.inMonth && "opacity-40"
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-8 place-items-center rounded-full text-sm font-semibold tabular-nums transition-colors",
                        isSelected
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : isToday
                            ? "ring-1 ring-primary text-primary"
                            : "text-foreground hover:bg-foreground/5"
                      )}
                    >
                      {cell.dayNum}
                    </span>
                    {lunar && (
                      <span className="max-w-full truncate text-[9px] leading-none text-muted-foreground">
                        {lunar}
                      </span>
                    )}
                    <span className="flex h-1.5 items-center justify-center gap-0.5">
                      {hasItems && (
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            isSelected ? "bg-primary" : "bg-primary/65"
                          )}
                        />
                      )}
                    </span>
                  </button>
                )
              }

              // Pulled-Down Expanded State: Borderless Month Grid with Full-Width Readable Event Pills
              const isFirstRow = idx < 7
              const totalPills = items.length + checkedGoals.length
              const shownPills = totalPills <= maxPills ? totalPills : Math.max(0, Math.min(maxPills, Math.floor((pillSpace - 10) / 16)))
              const pillItems = items.slice(0, shownPills)
              const overflowCount = totalPills - shownPills

              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => {
                    if (suppressClickRef.current) return
                    onSelectDay(cell.date)
                    onExpandedChange(false)
                  }}
                  aria-label={cell.date}
                  aria-pressed={isSelected}
                  aria-description={totalPills ? `共 ${totalPills} 项安排和打卡` : undefined}
                  className={cn(
                    "flex min-w-0 flex-col items-center justify-start gap-0.5 overflow-hidden px-0.5 py-0.5 transition-colors hover:bg-foreground/4",
                    !isFirstRow && "border-t-[0.5px] border-border/35",
                    !cell.inMonth && "opacity-35"
                  )}
                >
                  <span
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : isToday
                          ? "ring-1 ring-primary text-primary"
                          : "text-foreground"
                    )}
                  >
                    {cell.dayNum}
                  </span>

                  {showLunar && (
                    <span className="h-3 w-full shrink-0 truncate text-center text-[9px] leading-3 text-muted-foreground">
                      {lunar}
                    </span>
                  )}

                  <div className="flex w-full min-w-0 flex-1 flex-col gap-0.5">
                    {pillItems.map((item) => {
                      const foreign = Boolean(item.ownerId && item.ownerId !== "self")
                      return (
                        <span
                          key={item.id}
                          data-color={item.color || "purple"}
                          className={cn(
                            "h-3.5 w-full shrink-0 truncate rounded-[4px] px-1 text-left text-[10px] leading-3.5 font-medium [background:var(--card-bg)] text-(--card-ink)",
                            foreign && "border-[0.5px] border-dashed border-(--card-border)",
                            item.done && "line-through opacity-55"
                          )}
                        >
                          {item.demo ? `示例 · ${item.title}` : item.title}
                        </span>
                      )
                    })}
                    {checkedGoals.slice(0, Math.max(0, shownPills - pillItems.length)).map((g) => (
                      <span
                        key={g.id}
                        data-color={g.color || "green"}
                        className="h-3.5 w-full shrink-0 truncate px-1 text-left text-[10px] leading-3.5 font-medium text-(--card-accent)"
                      >
                        ✓{g.title}
                      </span>
                    ))}
                    {overflowCount > 0 && (
                      <span className="h-2.5 w-full shrink-0 px-0.5 text-center text-[9px] leading-2.5 font-semibold text-muted-foreground tabular-nums">
                        {shownPills ? `+${overflowCount}` : `${overflowCount} 项`}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Drag Handle Pill */}
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="calendar-dates"
            onClick={(event) => {
              if (event.detail && suppressClickRef.current) return
              onExpandedChange(!expanded)
            }}
            className="flex h-6 w-full shrink-0 cursor-ns-resize items-center justify-center gap-1 text-[11px] font-medium text-muted-foreground hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            {expanded ? <ChevronUpIcon className="size-3" /> : <ChevronDownIcon className="size-3" />}
            {expanded ? "收起月历" : "展开月历"}
          </button>
        </div>

        {/* Lower Pane: Selected Day Timeline (Spacious under Single-Row Week Strip) */}
        {!expanded && (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-0.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold tracking-tight text-foreground">
                {isSelectedToday
                  ? `今天 · ${displayDate(selectedDay, false, refYear)}`
                  : displayDate(selectedDay, true, refYear)}
              </h2>
              {selectedEntries.length > 0 && (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {selectedEntries.length} 项
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain pr-0.5 pb-2">
              <div className="flex flex-col gap-2">
                {selectedDayGoals.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                    {selectedDayGoals.map(({ goal, checked }) => (
                      <button
                        key={goal.id}
                        type="button"
                        data-color={goal.color || "purple"}
                        aria-pressed={checked}
                        title={checked ? "撤销打卡" : goal.ruleType === "total_duration" ? "记录时长" : "打卡"}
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
                  <Empty className="glass-pill-surface rounded-2xl border-[0.5px] py-10">
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <SparklesIcon />
                      </EmptyMedia>
                      <EmptyTitle>暂无安排</EmptyTitle>
                    </EmptyHeader>
                  </Empty>
                ) : (
                  <>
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

      <span
        aria-hidden="true"
        className="h-9 w-1 shrink-0 rounded-full [background:var(--swatch-fill)]"
      />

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
          {entry.demo && <span className="shrink-0 rounded-full bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground">示例</span>}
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
