import { useState, type FormEvent } from "react"
import { cn } from "cn"
import {
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  CrosshairIcon,
  FlagIcon,
  LayersIcon,
  Link2Icon,
  ListChecksIcon,
  LockIcon,
  MapPinIcon,
  PencilIcon,
  PlusIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import {
  countdownInfo,
  dateKey,
  displayDate,
  isMilestoneEntry,
  shortDateLabel,
  timeLabel,
} from "@/schedule.js"
import { CATEGORY_ICONS, KIND_META, type ScheduleEntry } from "@/types"

interface EntryDetailDialogProps {
  entry: ScheduleEntry | null
  allEntries: ScheduleEntry[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onToggleDone: (entry: ScheduleEntry) => void
  onToggleSubtask: (entryId: string, subtaskId: string) => void
  onAddSubtask: (entryId: string, text: string) => void
  onFocusOnMap: (entryId: string) => void
  onEdit: (entry: ScheduleEntry) => void
  onDelete: (entryId: string) => void
}

export function EntryDetailDialog({
  entry,
  allEntries,
  open,
  onOpenChange,
  onToggleDone,
  onToggleSubtask,
  onAddSubtask,
  onFocusOnMap,
  onEdit,
  onDelete,
}: EntryDetailDialogProps) {
  const [subtaskText, setSubtaskText] = useState("")

  if (!entry) return null

  const nowKey = dateKey()
  const refYear = nowKey.slice(0, 4)
  const milestone = isMilestoneEntry(entry)
  const countdown = milestone ? countdownInfo(entry.date, nowKey) : null
  const CategoryIcon = CATEGORY_ICONS[entry.category]
  const KindIcon = KIND_META[entry.kind].icon
  const isForeign = Boolean(entry.readOnly || (entry.ownerId && entry.ownerId !== "self"))

  // Separate progress for internal checklist ("子项") vs. linked external tasks ("关联待办")
  const subtasks = entry.subtasks || []
  const doneSubs = subtasks.filter((s) => s.done).length
  const subPercent = subtasks.length ? Math.round((doneSubs / subtasks.length) * 100) : 0

  const linkedTasks = allEntries.filter((item) => item.linkId === entry.id)
  const doneLinked = linkedTasks.filter((t) => t.done).length
  const linkedPercent = linkedTasks.length
    ? Math.round((doneLinked / linkedTasks.length) * 100)
    : 0

  const parentEvent =
    entry.kind === "task" && entry.linkId
      ? allEntries.find((item) => item.id === entry.linkId) || null
      : null

  const handleAddSubtask = (e: FormEvent) => {
    e.preventDefault()
    if (isForeign) return
    const trimmed = subtaskText.trim()
    if (!trimmed) return
    onAddSubtask(entry.id, trimmed)
    setSubtaskText("")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-color={entry.color || "purple"}
        className="glass-panel-surface max-h-[88dvh] overflow-y-auto rounded-3xl p-5 sm:max-w-md"
      >
        <DialogHeader className="gap-2.5 pr-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="bg-(--card-accent)/12 text-(--card-accent)">
              <KindIcon data-icon="inline-start" />
              {KIND_META[entry.kind].label}
            </Badge>
            {entry.demo && <Badge variant="outline">示例</Badge>}
            {milestone && (
              <Badge variant="secondary" className="bg-primary/12 text-primary">
                <FlagIcon data-icon="inline-start" />
                重要节点
              </Badge>
            )}
            <Badge variant="outline">
              <CategoryIcon data-icon="inline-start" />
              {entry.category}
            </Badge>
            {countdown && (
              <Badge className="bg-(--card-accent) text-(--solid-ink) tabular-nums">
                {countdown.label}
              </Badge>
            )}
            {isForeign && (
              <Badge variant="outline" className="border-dashed text-muted-foreground">
                <LockIcon data-icon="inline-start" />
                {entry.ownerName ? `${entry.ownerName} · 只读` : "共享只读"}
              </Badge>
            )}
          </div>

          <DialogTitle
            className={cn(
              "text-lg leading-snug font-bold tracking-tight text-foreground",
              entry.done && "line-through opacity-65"
            )}
          >
            {entry.title}
          </DialogTitle>

          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <CalendarIcon className="size-3.5 text-primary" />
              {entry.kind === "task" ? "截止 " : ""}
              {displayDate(entry.date, true, refYear)}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <ClockIcon className="size-3.5" />
              {timeLabel(entry)}
            </span>
            {entry.location && (
              <span className="inline-flex items-center gap-1">
                <MapPinIcon className="size-3.5" />
                {entry.location}
              </span>
            )}
            {milestone && entry.prepDays > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-(--card-accent)">
                <LayersIcon className="size-3.5" />
                提前准备 {entry.prepDays} 天
              </span>
            )}
          </DialogDescription>

          {parentEvent && (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-muted/50 px-3 py-1.5 text-xs text-muted-foreground">
              <Link2Icon className="size-3.5 text-primary" />
              <span>所属日程：</span>
              <span className="font-semibold text-foreground">{parentEvent.title}</span>
              <span className="tabular-nums">({shortDateLabel(parentEvent.date)})</span>
            </div>
          )}

          {entry.note && (
            <p className="rounded-xl bg-muted/40 px-3 py-2 text-xs leading-relaxed text-foreground/85 whitespace-pre-wrap">
              {entry.note}
            </p>
          )}
        </DialogHeader>

        {/* Section 1: Internal Checklist ("子项") */}
        {entry.kind !== "notice" && (
          <>
            <Separator />
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ListChecksIcon className="size-3.5 text-muted-foreground" />
                  子项清单
                </span>
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {subtasks.length ? `${doneSubs}/${subtasks.length}` : "暂无子项"}
                </span>
              </div>

              {subtasks.length > 0 && (
                <>
                  <Progress
                    value={subPercent}
                    className="**:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-indicator]:bg-(--card-accent)"
                  />
                  <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-0.5">
                    {subtasks.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex items-center gap-2.5 rounded-xl border-[0.5px] border-border/60 bg-muted/40 px-3 py-2 text-xs"
                      >
                        <Checkbox
                          checked={sub.done}
                          disabled={isForeign}
                          onCheckedChange={() => onToggleSubtask(entry.id, sub.id)}
                          aria-label={`切换子项 ${sub.text}`}
                        />
                        <span
                          className={cn(
                            "flex-1 leading-snug",
                            sub.done && "line-through opacity-55"
                          )}
                        >
                          {sub.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}

              {!isForeign && (
                <form onSubmit={handleAddSubtask}>
                  <InputGroup className="h-9 rounded-xl bg-background/80">
                    <InputGroupInput
                      value={subtaskText}
                      onChange={(e) => setSubtaskText(e.target.value)}
                      maxLength={120}
                      placeholder="添加条目内检查子项"
                      className="text-xs"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton type="submit" variant="secondary" size="xs">
                        <PlusIcon data-icon="inline-start" />
                        添加
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>
                </form>
              )}
            </div>
          </>
        )}

        {/* Section 2: Linked Tasks ("关联待办") — completely separate progress */}
        {entry.kind === "event" && linkedTasks.length > 0 && (
          <>
            <Separator />
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Link2Icon className="size-3.5 text-primary" />
                  关联待办
                </span>
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {doneLinked}/{linkedTasks.length}
                </span>
              </div>
              <Progress
                value={linkedPercent}
                className="**:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-indicator]:bg-primary"
              />
              <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto pr-0.5">
                {linkedTasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center gap-2.5 rounded-xl border-[0.5px] border-border/60 bg-muted/40 px-3 py-2 text-xs"
                  >
                    <Checkbox
                      checked={task.done}
                      disabled={Boolean(task.readOnly || task.ownerId !== "self")}
                      onCheckedChange={() => onToggleDone(task)}
                      aria-label={`切换关联待办 ${task.title}`}
                    />
                    <span
                      className={cn(
                        "flex-1 leading-snug",
                        task.done && "line-through opacity-55"
                      )}
                    >
                      {task.title}
                    </span>
                    <Badge variant="secondary" className="tabular-nums">
                      {shortDateLabel(task.date)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        <DialogFooter className="-mx-5 -mb-5 flex-row flex-wrap items-center justify-between gap-2 rounded-b-3xl border-t-[0.5px] bg-muted/40 px-5 py-3.5 sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {!isForeign && entry.kind !== "notice" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onToggleDone(entry)}
                className="rounded-full"
              >
                {entry.done ? (
                  <>
                    <RotateCcwIcon data-icon="inline-start" />
                    标为未完成
                  </>
                ) : (
                  <>
                    <CheckCircle2Icon data-icon="inline-start" />
                    标记完成
                  </>
                )}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onFocusOnMap(entry.id)}
              className="rounded-full"
            >
              <CrosshairIcon data-icon="inline-start" />
              在地图中查看
            </Button>
          </div>

          {!isForeign && (
            <div className="flex items-center gap-1.5">
              <Button
                variant="destructive"
                size="icon-sm"
                aria-label="删除安排"
                onClick={() => onDelete(entry.id)}
                className="rounded-full"
              >
                <Trash2Icon />
              </Button>
              <Button
                size="sm"
                onClick={() => onEdit(entry)}
                className="rounded-full px-3.5"
              >
                <PencilIcon data-icon="inline-start" />
                编辑
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
