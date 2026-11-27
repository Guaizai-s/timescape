import { cn } from "cn"
import {
  CalendarIcon,
  CheckSquareIcon,
  ChevronDownIcon,
  ClockIcon,
  FlagIcon,
  Link2Icon,
  PlusIcon,
  SunIcon,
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
import { entriesOnDate } from "@/data/repository.js"
import {
  addDays,
  countdownInfo,
  dateKey,
  daySegment,
  displayDate,
  isDateKey,
  isMilestoneEntry,
  startOfWeek,
  timeLabel,
  weekdays,
} from "@/schedule.js"
import { CATEGORY_ICONS, KIND_META, type ScheduleEntry } from "@/types"


interface TodayViewProps {
  entries: ScheduleEntry[]
  selectedDay: string
  onSelectDay: (day: string) => void
  onOpenDetail: (id: string) => void
  onToggleDone: (entry: ScheduleEntry) => void
  onNewEntry: () => void
}

interface StickyEntryCardProps {
  entry: ScheduleEntry
  subtitle: string
  linkedTitle?: string
  onOpenDetail: (id: string) => void
  onToggleDone: (entry: ScheduleEntry) => void
}

function StickyEntryCard({
  entry,
  subtitle,
  linkedTitle,
  onOpenDetail,
  onToggleDone,
}: StickyEntryCardProps) {
  const milestone = isMilestoneEntry(entry)
  const CategoryIcon = CATEGORY_ICONS[entry.category]
  const KindIcon = milestone ? FlagIcon : KIND_META[entry.kind].icon
  const countdown = milestone ? countdownInfo(entry.date, dateKey()) : null

  return (
    <article
      data-color={entry.color || "purple"}
      className={cn(
        "pastel-glass-card sticky-tilt-card relative flex items-center gap-3.5 rounded-2xl px-4 py-3.5",
        entry.done && "opacity-60"
      )}
    >
      <button
        type="button"
        onClick={() => onOpenDetail(entry.id)}
        className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-1.5 text-left outline-none"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge
            variant="secondary"
            className="bg-card text-(--card-ink) shadow-2xs"
          >
            <CategoryIcon data-icon="inline-start" />
            {entry.category}
          </Badge>
          <Badge
            variant="outline"
            className="border-border bg-card text-(--card-accent)"
          >
            <KindIcon data-icon="inline-start" />
            {milestone ? "考试 / 比赛" : KIND_META[entry.kind].shortLabel}
          </Badge>
          {countdown && (
            <Badge className="bg-(--card-accent) text-(--solid-ink)">
              {countdown.label}
            </Badge>
          )}
        </div>

        <h3
          className={cn(
            "w-full text-sm leading-snug font-semibold tracking-tight text-(--card-ink)",
            entry.done && "line-through"
          )}
        >
          {entry.title}
        </h3>

        <div className="flex flex-wrap items-center gap-2 text-xs text-(--card-ink)/75">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <ClockIcon className="size-3.5 shrink-0 opacity-75" />
            {subtitle}
          </span>
          {linkedTitle && (
            <span className="inline-flex items-center gap-1 truncate font-medium text-(--card-accent)">
              <Link2Icon className="size-3.5 shrink-0" />
              {linkedTitle}
            </span>
          )}
        </div>
      </button>

      {entry.kind !== "notice" && (
        <div className="flex shrink-0 items-center pl-1">
          <Checkbox
            checked={entry.done}
            onCheckedChange={() => onToggleDone(entry)}
            aria-label={`${entry.done ? "取消完成" : "标记完成"} ${entry.title}`}
            className="size-5 rounded-full border-(--card-accent)/60 bg-card data-checked:border-(--card-accent) data-checked:bg-(--card-accent) data-checked:text-(--solid-ink)"
          />
        </div>
      )}
    </article>
  )
}

export function TodayView({
  entries,
  selectedDay,
  onSelectDay,
  onOpenDetail,
  onToggleDone,
  onNewEntry,
}: TodayViewProps) {
  const nowKey = dateKey()
  const isToday = selectedDay === nowKey
  const weekStart = startOfWeek(selectedDay)

  const upcomingMilestones = entries
    .filter((item) => isMilestoneEntry(item) && !item.done && item.endDate >= nowKey)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6)

  const dayEntries = entriesOnDate(entries, selectedDay) as ScheduleEntry[]
  const timedEntries = dayEntries
    .filter(
      (e) =>
        e.kind === "event" ||
        isMilestoneEntry(e) ||
        (e.kind === "task" && Boolean(e.start))
    )
    .sort((a, b) => {
      const sa = daySegment(a, selectedDay)
      const sb = daySegment(b, selectedDay)
      return Number(sb.allDay) - Number(sa.allDay) || sa.start.localeCompare(sb.start)
    })

  const tasks = dayEntries.filter((e) => e.kind === "task" && !e.start)
  const notices = dayEntries.filter((e) => e.kind === "notice")

  return (
    <section
      aria-label="当日日程"
      className="size-full overflow-y-auto overscroll-contain px-4 pt-[calc(4.4rem+env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold tracking-tight">
              {isToday ? "今天" : displayDate(selectedDay)}
            </h1>

            <label className="glass-pill-surface relative inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-muted-foreground  hover:text-foreground">
              <CalendarIcon className="size-3.5 text-primary" />
              <span className="tabular-nums">{displayDate(selectedDay, true)}</span>
              <ChevronDownIcon className="size-3.5 opacity-60" />
              <input
                type="date"
                value={selectedDay}
                aria-label="选择日期"
                min="0001-01-01"
                max="9999-12-31"
                onChange={(e) => {
                  if (isDateKey(e.target.value)) onSelectDay(e.target.value)
                }}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </label>
          </div>
          {!isToday && <Button variant="outline" onClick={() => onSelectDay(nowKey)}>回到今天</Button>}
        </div>

        {/* 7-Day Week Strip */}
        <div
          role="group"
          aria-label="本周日期"
          className="glass-pill-surface grid grid-cols-7 gap-1 rounded-3xl p-1.5"
        >
          {Array.from({ length: 7 }, (_, idx) => {
            const day = addDays(weekStart, idx)
            const selected = day === selectedDay
            const isCurrentToday = day === nowKey
            const hasItems = entriesOnDate(entries, day).length > 0

            return (
              <button
                key={day}
                type="button"
                aria-pressed={selected}
                aria-current={isCurrentToday ? "date" : undefined}
                onClick={() => onSelectDay(day)}
                className={cn(
                  "relative flex min-h-14 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 ",
                  selected
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground hover:bg-foreground/5"
                )}
              >
                <span
                  className={cn(
                    "text-xs font-medium",
                    selected ? "text-primary-foreground/75" : "text-muted-foreground"
                  )}
                >
                  {weekdays[(idx + 1) % 7]}
                </span>
                <span
                  className={cn(
                    "grid size-7 place-items-center rounded-full text-sm font-semibold tabular-nums",
                    isCurrentToday && !selected && "ring-[0.5px] ring-primary"
                  )}
                >
                  {Number(day.slice(-2))}
                </span>
                {hasItems && (
                  <span
                    className={cn(
                      "size-1 rounded-full",
                      selected ? "bg-primary-foreground" : "bg-primary"
                    )}
                  />
                )}
              </button>
            )
          })}
        </div>

        {/* Upcoming Milestones Strip */}
        {upcomingMilestones.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {upcomingMilestones.map((ms) => {
              const cd = countdownInfo(ms.date, nowKey)
              return (
                <button
                  key={ms.id}
                  type="button"
                  data-color={ms.color || "purple"}
                  onClick={() => onOpenDetail(ms.id)}
                  className="pastel-glass-card inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                >
                  <FlagIcon className="size-3.5 text-(--card-accent)" />
                  <span className="max-w-44 truncate">{ms.title}</span>
                  <Badge
                    variant="secondary"
                    className="h-4.5 bg-card px-1.5 text-xs font-bold text-(--card-accent) tabular-nums"
                  >
                    {cd.label}
                  </Badge>
                </button>
              )
            })}
          </div>
        )}

        {/* Two-Column Sticky Note Board */}
        <div
          className={cn(
            "grid items-start gap-5 md:grid-cols-2"
          )}
        >
          {/* Left Column: Timed Schedule */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                {isToday ? "今日行程" : "当日行程"}
              </h2>
              <Badge variant="secondary" className="tabular-nums">
                {timedEntries.length} 项
              </Badge>
            </div>

            {timedEntries.length === 0 ? (
              <Empty className="glass-pill-surface rounded-2xl border-[0.5px] py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <SunIcon />
                  </EmptyMedia>
                  <EmptyTitle>暂无日程</EmptyTitle>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={onNewEntry}>
                    <PlusIcon data-icon="inline-start" />
                    添加安排
                  </Button>
                </EmptyContent>
              </Empty>
            ) : (
              <div className="flex flex-col gap-3">
                {timedEntries.map((entry) => {
                  const seg = daySegment(entry, selectedDay)
                  const spanInfo = seg.allDay
                    ? "全天"
                    : seg.end
                      ? `${seg.start} – ${seg.end}`
                      : seg.start
                  return (
                    <StickyEntryCard
                      key={entry.id}
                      entry={entry}
                      subtitle={spanInfo}
                      onOpenDetail={onOpenDetail}
                      onToggleDone={onToggleDone}
                    />
                  )
                })}
              </div>
            )}
          </div>

          {/* Right Column: Tasks & Notices */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold tracking-tight text-foreground">
                {isToday ? "待办与提醒" : "待办与提醒"}
              </h2>
              <Badge variant="secondary" className="tabular-nums">
                {tasks.length + notices.length} 项
              </Badge>
            </div>

            {tasks.length === 0 && notices.length === 0 ? (
              <Empty className="glass-pill-surface rounded-2xl border-[0.5px] py-8">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <CheckSquareIcon />
                  </EmptyMedia>
                  <EmptyTitle>暂无待办事项</EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-col gap-3">
                {tasks.map((entry) => {
                  const parent = entries.find((p) => p.id === entry.linkId)
                  return (
                    <StickyEntryCard
                      key={entry.id}
                      entry={entry}
                      subtitle="待办事项"
                      linkedTitle={parent?.title}
                      onOpenDetail={onOpenDetail}
                      onToggleDone={onToggleDone}
                    />
                  )
                })}
                {notices.map((entry) => (
                  <StickyEntryCard
                    key={entry.id}
                    entry={entry}
                    subtitle={timeLabel(entry)}
                    onOpenDetail={onOpenDetail}
                    onToggleDone={onToggleDone}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
