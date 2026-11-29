import { cn } from "cn"
import {
  CalendarRangeIcon,
  ClockIcon,
  FlagIcon,
  FolderOpenIcon,
  LayersIcon,
  Link2Icon,
  PlusIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Progress } from "@/components/ui/progress"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  countdownInfo,
  dateKey,
  displayDate,
  isMilestoneEntry,
  timeLabel,
} from "@/schedule.js"
import {
  CATEGORY_ICONS,
  FILTER_KIND_OPTIONS,
  KIND_META,
  type FilterKind,
  type ScheduleEntry,
} from "@/types"

interface AllViewProps {
  entries: ScheduleEntry[]
  filter: FilterKind
  onFilterChange: (next: FilterKind) => void
  onOpenDetail: (id: string) => void
  onNewEntry: () => void
}

export function AllView({
  entries,
  filter,
  onFilterChange,
  onOpenDetail,
  onNewEntry,
}: AllViewProps) {
  const nowKey = dateKey()
  const refYear = nowKey.slice(0, 4)

  const filtered = entries
    .filter((entry) => (filter === "all" ? true : entry.kind === filter))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || (a.start || "").localeCompare(b.start || "")
    )

  return (
    <section
      aria-label="全部日程"
      className="size-full overflow-y-auto overscroll-contain px-4 pt-[calc(4.4rem+env(safe-area-inset-top))] pb-[calc(6.5rem+env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4">
        {/* Unified 3-kind filter bar matching EntryEditorDialog */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="glass-pill-surface rounded-full p-1">
            <ToggleGroup
              spacing={1}
              size="sm"
              value={[filter]}
              onValueChange={(vals) => {
                const next = vals[0] as FilterKind | undefined
                if (next) onFilterChange(next)
              }}
            >
              {FILTER_KIND_OPTIONS.map((opt) => (
                <ToggleGroupItem
                  key={opt.value}
                  value={opt.value}
                  className="rounded-full px-3 text-xs font-semibold data-pressed:bg-primary data-pressed:text-primary-foreground"
                >
                  {opt.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            共 {filtered.length} 项
          </span>
        </div>

        {/* Entries Grid */}
        {filtered.length === 0 ? (
          <Empty className="glass-pill-surface rounded-2xl border-[0.5px] py-12">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FolderOpenIcon />
              </EmptyMedia>
              <EmptyTitle>暂无安排</EmptyTitle>
            </EmptyHeader>
            <EmptyContent>
              <Button size="sm" onClick={onNewEntry}>
                <PlusIcon data-icon="inline-start" />
                新建安排
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((entry) => {
              const ms = isMilestoneEntry(entry)
              const cd = ms ? countdownInfo(entry.date, nowKey) : null
              const CategoryIcon = CATEGORY_ICONS[entry.category]
              const KindIcon = KIND_META[entry.kind].icon
              const subtasks = entry.subtasks || []
              const doneSubs = subtasks.filter((s) => s.done).length
              const subPercent = subtasks.length
                ? Math.round((doneSubs / subtasks.length) * 100)
                : 0
              const linkedCount =
                entry.kind === "event"
                  ? entries.filter((item) => item.linkId === entry.id).length
                  : 0
              const isForeign = Boolean(entry.ownerId && entry.ownerId !== "self")

              return (
                <Card
                  key={entry.id}
                  size="sm"
                  data-color={entry.color || "purple"}
                  onClick={() => onOpenDetail(entry.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      onOpenDetail(entry.id)
                    }
                  }}
                  className={cn(
                    "pastel-glass-card relative cursor-pointer rounded-2xl ring-0",
                    entry.done && "opacity-60",
                    isForeign && "border-dashed opacity-90"
                  )}
                >
                  <CardHeader>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant="secondary"
                        className="bg-card text-(--card-ink)"
                      >
                        <CategoryIcon data-icon="inline-start" />
                        {entry.category}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="border-border bg-card text-(--card-accent)"
                      >
                        <KindIcon data-icon="inline-start" />
                        {KIND_META[entry.kind].shortLabel}
                      </Badge>
                      {entry.demo && <Badge variant="outline">示例</Badge>}
                      {ms && (
                        <Badge
                          variant="secondary"
                          className="bg-card text-(--card-accent)"
                        >
                          <FlagIcon data-icon="inline-start" />
                          重要节点
                        </Badge>
                      )}
                      {isForeign && entry.ownerName && (
                        <Badge
                          variant="outline"
                          className="border-dashed bg-card text-muted-foreground"
                        >
                          {entry.ownerName}
                        </Badge>
                      )}
                    </div>
                    {cd && (
                      <CardAction>
                        <Badge className="bg-(--card-accent) text-(--solid-ink) tabular-nums">
                          {cd.label}
                        </Badge>
                      </CardAction>
                    )}
                    <CardTitle
                      className={cn(
                        "pt-1 text-sm font-semibold text-(--card-ink)",
                        entry.done && "line-through"
                      )}
                    >
                      {entry.title}
                    </CardTitle>
                    <CardDescription className="flex flex-wrap items-center gap-2 text-xs text-(--card-ink)/75">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CalendarRangeIcon className="size-3.5 shrink-0 opacity-75" />
                        {displayDate(entry.date, false, refYear)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <ClockIcon className="size-3.5 shrink-0 opacity-75" />
                        {timeLabel(entry)}
                      </span>
                      {ms && entry.prepDays > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-(--card-accent)">
                          <LayersIcon className="size-3.5 shrink-0" />
                          提前 {entry.prepDays} 天
                        </span>
                      )}
                      {linkedCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-(--card-accent)">
                          <Link2Icon className="size-3.5 shrink-0" />
                          {linkedCount} 项待办
                        </span>
                      )}
                    </CardDescription>
                  </CardHeader>

                  {subtasks.length > 0 && (
                    <CardContent className="flex flex-col gap-1.5 pt-0">
                      <div className="flex items-center justify-between text-xs font-medium text-(--card-ink)/75">
                        <span>子项清单</span>
                        <span className="tabular-nums">
                          {doneSubs}/{subtasks.length}
                        </span>
                      </div>
                      <Progress
                        value={subPercent}
                        className="**:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:bg-card **:data-[slot=progress-indicator]:bg-(--card-accent)"
                      />
                    </CardContent>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
