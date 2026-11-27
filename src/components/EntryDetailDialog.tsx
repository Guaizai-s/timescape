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
  const KindIcon = milestone ? FlagIcon : KIND_META[entry.kind].icon

  const subtasks = entry.subtasks || []
  const linkedTasks = allEntries.filter((item) => item.linkId === entry.id)
  const totalItems = subtasks.length + linkedTasks.length
  const completedItems =
    subtasks.filter((s) => s.done).length + linkedTasks.filter((t) => t.done).length
  const progressPercent = totalItems ? Math.round((completedItems / totalItems) * 100) : 0

  const handleAddSubtask = (e: FormEvent) => {
    e.preventDefault()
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
              {milestone ? "考试 / 比赛" : KIND_META[entry.kind].label}
            </Badge>
            <Badge variant="outline">
              <CategoryIcon data-icon="inline-start" />
              {entry.category}
            </Badge>
            {countdown && (
              <Badge className="bg-(--card-accent) text-(--solid-ink) tabular-nums">
                {countdown.label}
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
              {displayDate(entry.date, true, refYear)}
            </span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <ClockIcon className="size-3.5" />
              {timeLabel(entry)}
            </span>
            {entry.prepDays > 0 && (
              <span className="inline-flex items-center gap-1 font-medium text-(--card-accent)">
                <LayersIcon className="size-3.5" />
                提前备考 {entry.prepDays} 天
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {entry.kind !== "notice" && (
          <>
            <Separator />

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ListChecksIcon className="size-3.5 text-muted-foreground" />
                  任务清单
                </span>
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {totalItems ? `${completedItems}/${totalItems}` : "暂无子任务"}
                </span>
              </div>

              {totalItems > 0 && (
                <Progress
                  value={progressPercent}
                  className="**:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-indicator]:bg-(--card-accent)"
                />
              )}

              {totalItems > 0 && (
                <ul className="flex max-h-48 flex-col gap-1.5 overflow-y-auto pr-0.5">
                  {subtasks.map((sub) => (
                    <li
                      key={sub.id}
                      className="flex items-center gap-2.5 rounded-xl border-[0.5px] border-border/60 bg-muted/40 px-3 py-2 text-xs"
                    >
                      <Checkbox
                        checked={sub.done}
                        onCheckedChange={() => onToggleSubtask(entry.id, sub.id)}
                        aria-label={`切换子任务 ${sub.text}`}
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
                  {linkedTasks.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center gap-2.5 rounded-xl border-[0.5px] border-border/60 bg-muted/40 px-3 py-2 text-xs"
                    >
                      <Checkbox
                        checked={task.done}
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
                        <Link2Icon data-icon="inline-start" />
                        {shortDateLabel(task.date)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}

              <form onSubmit={handleAddSubtask}>
                <InputGroup className="h-9 rounded-xl bg-background/80">
                  <InputGroupInput
                    value={subtaskText}
                    onChange={(e) => setSubtaskText(e.target.value)}
                    maxLength={120}
                    placeholder="添加子任务"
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
            </div>
          </>
        )}

        <DialogFooter className="-mx-5 -mb-5 flex-row flex-wrap items-center justify-between gap-2 rounded-b-3xl border-t-[0.5px] bg-muted/40 px-5 py-3.5 sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {entry.kind !== "notice" && (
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
