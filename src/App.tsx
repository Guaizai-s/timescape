import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { toast } from "sonner"
import {
  AlertCircleIcon,
  CalendarDaysIcon,
  LayoutGridIcon,
  MapIcon,
  PlusIcon,
  SettingsIcon,
  TargetIcon,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { AllView } from "@/components/AllView"
import { CalendarView } from "@/components/CalendarView"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { EntryDetailDialog } from "@/components/EntryDetailDialog"
import { EntryEditorDialog } from "@/components/EntryEditorDialog"
import { GoalCheckInDialog } from "@/components/GoalCheckInDialog"
import { GoalEditorDialog } from "@/components/GoalEditorDialog"
import { GoalsView } from "@/components/GoalsView"
import { MapStage, type MapStageHandle } from "@/components/MapStage"
import { SettingsDialog } from "@/components/SettingsDialog"
import { SpaceSwitcher, type MemberFilter } from "@/components/SpaceSwitcher"
import { goalActiveOn, reconcileGoalCompletion } from "@/data/goals.js"
import {
  loadSchedule,
  normalizeEntry,
  normalizeSchedule,
  STORAGE_KEY,
  updateSchedule,
} from "@/data/repository.js"
import {
  DEMO_SHARED_SPACE_ID,
  getSharedDemoEntries,
  PERSONAL_SPACE_ID,
} from "@/data/shared"
import { dateKey, exampleEntries, isDateKey } from "@/schedule.js"
import type {
  EntryKind,
  FilterKind,
  Goal,
  GoalCheckIn,
  ScheduleData,
  ScheduleEntry,
  ViewTab,
  ZoomLevel,
} from "@/types"

const ZOOM_LEVELS: { value: ZoomLevel; label: string }[] = [
  { value: "week", label: "周" },
  { value: "month", label: "月" },
  { value: "quarter", label: "季" },
  { value: "year", label: "年" },
]

function makeId(prefix = "sub") {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

function mergeEditedFields<T extends object>(current: T, original: T | null, edited: T): T {
  if (!original) return edited
  const merged = { ...current }
  for (const key of Object.keys(edited) as (keyof T)[]) {
    const before = original[key]
    const after = edited[key]
    if (Object.is(before, after)) continue
    if (Array.isArray(before) && Array.isArray(after) && JSON.stringify(before) === JSON.stringify(after)) continue
    merged[key] = after
  }
  return merged
}

export function App() {
  const initialLoad = useMemo(() => {
    try {
      return {
        data: loadSchedule(dateKey()) as ScheduleData,
        readError: false,
        firstRun: localStorage.getItem(STORAGE_KEY) === null,
      }
    } catch {
      return {
        data: normalizeSchedule({ entries: [], theme: "system" }) as ScheduleData,
        readError: true,
        firstRun: false,
      }
    }
  }, [])

  const [data, setData] = useState<ScheduleData>(initialLoad.data)
  const [storageReadError, setStorageReadError] = useState(initialLoad.readError)
  const [welcomeOpen, setWelcomeOpen] = useState(initialLoad.firstRun)

  const [tab, setTab] = useState<ViewTab>("map")
  const [selectedDay, setSelectedDay] = useState<string>(() => dateKey())
  const [mapDate, setMapDate] = useState<string>(() => dateKey())
  const [mapLevel, setMapLevel] = useState<ZoomLevel>("year")
  const [filter, setFilter] = useState<FilterKind>("all")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light")

  // Shared space preview state (non-persisted synced entries stay separate from localStorage)
  const [spaceId, setSpaceId] = useState<string>(PERSONAL_SPACE_ID)
  const [memberFilter, setMemberFilter] = useState<MemberFilter>("all")

  const [detailId, setDetailId] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState<boolean>(false)
  const [editingEntry, setEditingEntry] = useState<ScheduleEntry | null>(null)
  const [editorDefaultDate, setEditorDefaultDate] = useState<string>(() => dateKey())
  const [editorDefaultKind, setEditorDefaultKind] = useState<EntryKind>("event")

  const [goalEditorOpen, setGoalEditorOpen] = useState<boolean>(false)
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null)
  const [checkInEditor, setCheckInEditor] = useState<{ goalId: string; date: string } | null>(null)

  const mapRef = useRef<MapStageHandle>(null)

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.storageArea !== localStorage || (event.key !== STORAGE_KEY && event.key !== null)) return
      try {
        setData(loadSchedule(dateKey()) as ScheduleData)
        setStorageReadError(false)
        if (localStorage.getItem(STORAGE_KEY) !== null) setWelcomeOpen(false)
      } catch {
        setStorageReadError(true)
      }
    }
    window.addEventListener("storage", sync)
    return () => window.removeEventListener("storage", sync)
  }, [])

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const applyTheme = () => {
      const dark = data.theme === "dark" || (data.theme === "system" && media.matches)
      document.documentElement.classList.toggle("dark", dark)
      document.documentElement.style.colorScheme = dark ? "dark" : "light"
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute(
          "content",
          getComputedStyle(document.documentElement).getPropertyValue("--gray-1").trim()
        )
      setResolvedTheme(dark ? "dark" : "light")
    }
    applyTheme()
    media.addEventListener("change", applyTheme)
    return () => media.removeEventListener("change", applyTheme)
  }, [data.theme])

  const visibleEntries = useMemo(() => {
    const sharedEntries =
      spaceId === DEMO_SHARED_SPACE_ID ? getSharedDemoEntries(dateKey()) : []
    const combined = [...data.entries, ...sharedEntries]
    if (spaceId === PERSONAL_SPACE_ID) return data.entries
    if (memberFilter === "self") {
      return combined.filter((e) => (e.ownerId || "self") === "self")
    }
    if (memberFilter !== "all") {
      return combined.filter((e) => e.ownerId === memberFilter)
    }
    return combined
  }, [data.entries, spaceId, memberFilter])

  const persist = async (update: (current: ScheduleData) => ScheduleData | null): Promise<boolean> => {
    if (storageReadError) {
      toast.error("现有存储存在读取异常，请先导出备份后再试。")
      return false
    }
    try {
      const saved = await updateSchedule(dateKey(), update) as ScheduleData | null
      if (!saved) return false
      setData(saved)
      return true
    } catch {
      toast.error("无法写入浏览器本地存储，请检查存储空间或权限。")
      return false
    }
  }

  const withoutEntries = (entries: ScheduleEntry[], ids: Set<string>): ScheduleEntry[] =>
    entries
      .filter((item) => !ids.has(item.id))
      .map((item) => (ids.has(item.linkId) ? { ...item, linkId: "" } : item))

  const handleZoomPreset = (level: ZoomLevel) => {
    setMapLevel(level)
    mapRef.current?.setPresetLevel(level)
  }

  const handleToggleDone = async (entry: ScheduleEntry) => {
    if (entry.readOnly || (entry.ownerId && entry.ownerId !== "self")) return
    const previousDone = entry.done
    const nextDone = !previousDone
    if (!(await persist((current) => ({
      ...current,
      entries: current.entries.map((item) => item.id === entry.id ? { ...item, done: nextDone } : item),
    })))) return

    toast(nextDone ? `已完成「${entry.title}」` : `已恢复「${entry.title}」`, {
      action: {
        label: "撤销",
        onClick: () => persist((current) => ({
          ...current,
          entries: current.entries.map((item) => item.id === entry.id ? { ...item, done: previousDone } : item),
        })),
      },
    })
  }

  const handleToggleSubtask = (entryId: string, subtaskId: string) => {
    const subtask = data.entries.find((item) => item.id === entryId)?.subtasks?.find((item) => item.id === subtaskId)
    if (!subtask) return
    void persist((current) => ({
      ...current,
      entries: current.entries.map((item) => item.id === entryId ? {
        ...item,
        subtasks: (item.subtasks || []).map((s) => s.id === subtaskId ? { ...s, done: !subtask.done } : s),
      } : item),
    }))
  }

  const handleAddSubtask = (entryId: string, text: string) => {
    const subtask = { id: makeId("sub"), text, done: false }
    void persist((current) => ({
      ...current,
      entries: current.entries.map((item) => item.id === entryId
        ? normalizeEntry({ ...item, subtasks: [...(item.subtasks || []), subtask] }) as ScheduleEntry
        : item),
    }))
  }

  const handleSaveEntry = async (entry: ScheduleEntry, isEdit: boolean) => {
    const saved = await persist((current) => {
      if (isEdit && !current.entries.some((item) => item.id === entry.id)) {
        toast.error("这条安排已在其他窗口删除。")
        return null
      }
      return {
        ...current,
        entries: isEdit
          ? current.entries.map((item) => item.id === entry.id ? mergeEditedFields(item, editingEntry, entry) : item)
          : [...current.entries, entry],
      }
    })
    if (!saved) return

    setSelectedDay(entry.date)
    setMapDate(entry.date)
    setEditorOpen(false)
    setEditingEntry(null)
    if (tab === "all" && filter !== "all") setFilter(entry.kind)
    toast.success(isEdit ? "安排已更新" : "已添加新安排")

    if (tab === "map") {
      requestAnimationFrame(() => mapRef.current?.focusEntry(entry.id))
    }
  }

  const handleDeleteEntry = async (id: string) => {
    const removed: { entry?: ScheduleEntry; children: Set<string>; goals: Set<string> } = {
      children: new Set(), goals: new Set(),
    }
    const saved = await persist((current) => {
      removed.entry = current.entries.find((item) => item.id === id)
      if (!removed.entry) return null
      removed.children = new Set(current.entries.filter((item) => item.linkId === id).map((item) => item.id))
      removed.goals = new Set(current.goals.filter((item) => item.linkedEntryId === id).map((item) => item.id))
      return { ...current, entries: withoutEntries(current.entries, new Set([id])) }
    })
    const deleted = removed.entry
    if (!saved || !deleted) return

    setDetailId((curr) => (curr === id ? null : curr))
    setEditorOpen(false)
    setEditingEntry(null)

    toast(`已删除「${deleted.title}」`, {
      action: {
        label: "撤销",
        onClick: async () => {
          if (await persist((current) => {
            if (current.entries.some((item) => item.id === id)) return null
            return {
              ...current,
              entries: [...current.entries.map((item) => removed.children.has(item.id) && !item.linkId
                ? { ...item, linkId: id } : item), deleted],
              goals: current.goals.map((item) => removed.goals.has(item.id) && !item.linkedEntryId
                ? { ...item, linkedEntryId: id } : item),
            }
          })) toast.success("已恢复删除的安排")
        },
      },
    })
  }

  // Goal & Check-in handlers
  const handleSaveGoal = async (goal: Goal, isEdit: boolean) => {
    const saved = await persist((current) => {
      if (isEdit && !current.goals.some((item) => item.id === goal.id)) {
        toast.error("这个目标已在其他窗口删除。")
        return null
      }
      const existing = current.goals.find((item) => item.id === goal.id)
      const updated = existing ? mergeEditedFields(existing, editingGoal, goal) : goal
      const ready = reconcileGoalCompletion(updated, current.checkIns) as Goal
      return { ...current, goals: existing
        ? current.goals.map((item) => item.id === goal.id ? ready : item)
        : [...current.goals, ready] }
    })
    if (!saved) return
    setGoalEditorOpen(false)
    setEditingGoal(null)
    toast.success(isEdit ? "目标已更新" : "已创建新目标")
  }

  const handleDeleteGoal = async (id: string) => {
    const removed: { goal?: Goal; checkIns: GoalCheckIn[] } = { checkIns: [] }
    const saved = await persist((current) => {
      removed.goal = current.goals.find((item) => item.id === id)
      if (!removed.goal) return null
      removed.checkIns = current.checkIns.filter((item) => item.goalId === id)
      return {
        ...current,
        goals: current.goals.filter((item) => item.id !== id),
        checkIns: current.checkIns.filter((item) => item.goalId !== id),
      }
    })
    const deleted = removed.goal
    if (!saved || !deleted) return
    setGoalEditorOpen(false)
    setEditingGoal(null)
    toast(`已删除目标「${deleted.title}」及其打卡记录`, {
      action: {
        label: "撤销",
        onClick: async () => {
          if (await persist((current) => current.goals.some((item) => item.id === id) ? null : {
            ...current,
            goals: [...current.goals, deleted],
            checkIns: [...current.checkIns, ...removed.checkIns],
          })) toast.success("已恢复目标及打卡记录")
        },
      },
    })
  }

  const updateCheckIn = async (
    goalId: string,
    date: string,
    action: "add" | "remove" | "edit",
    note?: string,
    value?: number
  ) => {
    let message = ""
    const saved = await persist((current) => {
      const today = dateKey()
      const goal = current.goals.find((item) => item.id === goalId)
      if (!goal || !isDateKey(date) || date > today || !goalActiveOn(goal, date)) {
        toast.error("请选择目标有效期内且不晚于今天的日期。")
        return null
      }
      const existing = current.checkIns.find((item) => item.goalId === goalId && item.date === date)
      if ((action === "add" && existing) || (action === "remove" && !existing)) return null
      if (action !== "remove" && (
        (goal.ruleType === "total_duration" && (value === undefined || value <= 0)) ||
        (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 100000))
      )) {
        toast.error("请输入有效的打卡数值。")
        return null
      }
      let checkIns: GoalCheckIn[]
      if (action === "remove") {
        checkIns = current.checkIns.filter((item) => item.id !== existing?.id)
        message = `已撤销「${goal.title}」${date} 打卡`
      } else if (existing) {
        checkIns = current.checkIns.map((item) => item.id === existing.id ? { ...item, note: note ?? item.note, value } : item)
        message = `已更新「${goal.title}」打卡记录`
      } else {
        checkIns = [...current.checkIns, {
          id: makeId("ci"), goalId, date, createdAt: new Date().toISOString(), note: note || "", value,
        }]
        message = `已打卡「${goal.title}」`
      }
      const updated = reconcileGoalCompletion(goal, checkIns, today) as Goal
      if (goal.status === "active" && updated.status === "completed") message = `恭喜！目标「${goal.title}」已达成并归入战绩`
      return { ...current, checkIns, goals: current.goals.map((item) => item.id === goalId ? updated : item) }
    })
    if (saved) toast.success(message)
    return saved
  }

  const handleQuickCheckIn = (goalId: string, date: string) => {
    const goal = data.goals.find((item) => item.id === goalId)
    if (!goal) return
    const checked = data.checkIns.some((item) => item.goalId === goalId && item.date === date)
    if (checked || goal.ruleType !== "total_duration") {
      void updateCheckIn(goalId, date, checked ? "remove" : "add")
    } else {
      setCheckInEditor({ goalId, date })
    }
  }

  const handleRestartGoal = async (goalId: string) => {
    if (await persist((current) => ({
      ...current,
      goals: current.goals.map((item) => item.id === goalId
        ? { ...item, status: "active", startDate: dateKey(), completedAt: "" }
        : item),
    }))) {
      toast.success("已开启新一轮目标周期")
    }
  }

  const handleToggleDemo = async () => {
    const clear = data.entries.some((item) => item.demo)
    if (await persist((current) => {
      const demoIds = new Set(current.entries.filter((item) => item.demo).map((item) => item.id))
      const entries = clear ? withoutEntries(current.entries, demoIds) : [
        ...current.entries,
        ...(exampleEntries(dateKey()) as ScheduleEntry[]).filter((demo) => !current.entries.some((item) => item.id === demo.id)),
      ]
      return { ...current, entries }
    })) {
      toast.success(clear ? "已清除示例日程" : "已载入示例日程")
    }
  }

  const finishWelcome = async (keepExamples: boolean) => {
    if (await persist((current) => keepExamples ? current : {
      ...current,
      entries: withoutEntries(current.entries, new Set(current.entries.filter((item) => item.demo).map((item) => item.id))),
    })) setWelcomeOpen(false)
  }

  const handleExportBackup = () => {
    try {
      const content = storageReadError
        ? localStorage.getItem(STORAGE_KEY)
        : JSON.stringify(data, null, 2)
      if (!content) throw new Error("没有可导出的数据。")
      const url = URL.createObjectURL(
        new Blob([content], { type: "application/json" })
      )
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = `timescape-${dateKey()}.json`
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success("已导出备份（含日程、目标与打卡记录）")
    } catch {
      toast.error("导出失败，请检查浏览器存储权限。")
    }
  }

  const handleImportFile = async (file: File) => {
    try {
      if (file.size > 5_000_000) throw new Error("备份文件不能超过 5 MB。")
      const imported = normalizeSchedule(
        JSON.parse(await file.text())
      ) as ScheduleData
      const addedEntryIds = new Set<string>()
      const addedGoalIds = new Set<string>()
      const addedCheckInIds = new Set<string>()
      const saved = await persist((current) => {
        const existingEntryIds = new Set(current.entries.map((item) => item.id))
        const existingGoalIds = new Set(current.goals.map((item) => item.id))
        const existingCheckInKeys = new Set(current.checkIns.map((item) => `${item.goalId}|${item.date}`))
        const existingCheckInIds = new Set(current.checkIns.map((item) => item.id))
        const addedEntries = imported.entries.filter((item) => !existingEntryIds.has(item.id))
        const addedGoals = imported.goals.filter((item) => !existingGoalIds.has(item.id))
        const addedCheckIns = imported.checkIns.filter((item) =>
          !existingCheckInKeys.has(`${item.goalId}|${item.date}`) && !existingCheckInIds.has(item.id)
        )
        if (!addedEntries.length && !addedGoals.length && !addedCheckIns.length) {
          toast.info("没有新增记录，同编号数据已保留")
          return null
        }
        addedEntries.forEach((item) => addedEntryIds.add(item.id))
        addedGoals.forEach((item) => addedGoalIds.add(item.id))
        addedCheckIns.forEach((item) => addedCheckInIds.add(item.id))
        return {
          ...current,
          entries: [...current.entries, ...addedEntries],
          goals: [...current.goals, ...addedGoals],
          checkIns: [...current.checkIns, ...addedCheckIns],
        }
      })
      if (saved) {
        toast(
          `已导入 ${addedEntryIds.size} 项安排、${addedGoalIds.size} 个目标、${addedCheckInIds.size} 条打卡`,
          {
            action: {
              label: "撤销",
              onClick: async () => {
                if (await persist((current) => ({
                  ...current,
                  entries: withoutEntries(current.entries, addedEntryIds),
                  goals: current.goals.filter((item) => !addedGoalIds.has(item.id)),
                  checkIns: current.checkIns.filter((item) => !addedCheckInIds.has(item.id)),
                }))) toast.success("已撤销导入")
              },
            },
          }
        )
      }
    } catch (error) {
      toast.error(
        error instanceof SyntaxError
          ? "备份不是有效的 JSON 文件。"
          : (error as Error).message
      )
    }
  }

  const activeDetailEntry = useMemo(
    () => (detailId ? visibleEntries.find((e) => e.id === detailId) || null : null),
    [visibleEntries, detailId]
  )

  const openNewEditor = () => {
    setEditingEntry(null)
    setEditorDefaultDate(tab === "calendar" ? selectedDay : tab === "map" ? mapDate : dateKey())
    setEditorDefaultKind(tab === "all" && filter !== "all" ? filter : "event")
    setEditorOpen(true)
  }

  const checkInGoal = data.goals.find((goal) => goal.id === checkInEditor?.goalId)

  return (
    <TooltipProvider delay={180}>
      <div className="ambient-stage" aria-hidden="true">
        <div className="ambient-grid" />
      </div>

      {/* 100dvh Zero-Scroll Application Shell */}
      <div className="relative z-10 h-dvh w-full overflow-hidden">
        {/* Single-Row Floating Glass Top Bar */}
        <header
          aria-label="顶栏导航"
          className={cn(
            "pointer-events-none fixed inset-x-3 top-[max(0.65rem,env(safe-area-inset-top))] z-30 grid items-center gap-x-2",
            tab === "map"
              ? "grid-cols-[minmax(0,1fr)_auto] grid-rows-[48px_40px] sm:h-12 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:grid-rows-1"
              : "h-12 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
          )}
        >
          {/* Left: Shared Space Switcher on Map & Calendar */}
          <div className="col-start-1 row-start-1 min-w-0 justify-self-start">
            {(tab === "map" || tab === "calendar") && (
              <SpaceSwitcher
                spaceId={spaceId}
                memberFilter={memberFilter}
                onSpaceChange={setSpaceId}
                onMemberFilterChange={setMemberFilter}
              />
            )}
          </div>

          {/* Center: 4-Segment Zoom ToggleGroup in Map View, or Page Title Pill */}
          <div className={cn("justify-self-center", tab === "map" ? "col-span-2 col-start-1 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1" : "col-start-2 row-start-1")}>
            {tab === "map" ? (
              <div className="glass-pill-surface pointer-events-auto rounded-full p-1">
                <ToggleGroup
                  spacing={1}
                  size="sm"
                  aria-label="地图缩放层级"
                  value={[mapLevel]}
                  onValueChange={(vals) => {
                    const next = vals[0] as ZoomLevel | undefined
                    if (next) handleZoomPreset(next)
                  }}
                >
                  {ZOOM_LEVELS.map((lv) => (
                    <ToggleGroupItem
                      key={lv.value}
                      value={lv.value}
                      className="h-8 min-w-9.5 rounded-full px-3 text-xs font-semibold data-pressed:bg-primary data-pressed:text-primary-foreground data-pressed:shadow-xs"
                    >
                      {lv.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            ) : tab === "calendar" ? null : (
              <div className="glass-pill-surface pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-foreground">
                {tab === "goals" ? (
                  <>
                    <TargetIcon className="size-3.5 text-(--brand)" />
                    <span>目标</span>
                  </>
                ) : (
                  <>
                    <LayoutGridIcon className="size-3.5 text-(--brand)" />
                    <span>全部</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Settings */}
          <div className={cn("row-start-1 justify-self-end", tab === "map" ? "col-start-2 sm:col-start-3" : "col-start-3")}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSettingsOpen(true)}
              aria-label="设置"
              className="glass-pill-surface pointer-events-auto h-10 rounded-full px-3.5 text-xs font-semibold"
            >
              <SettingsIcon data-icon="inline-start" />
              <span className="hidden sm:inline">设置</span>
            </Button>
          </div>
        </header>

        {/* Storage Read Warning Banner */}
        {storageReadError && (
          <div className="fixed top-16 left-1/2 z-40 w-[min(92vw,30rem)] -translate-x-1/2">
            <Alert variant="destructive" className="glass-panel-surface rounded-2xl">
              <AlertCircleIcon />
              <AlertTitle>本地存储数据读取失败</AlertTitle>
              <AlertDescription>请在设置中导出备份后恢复数据。</AlertDescription>
            </Alert>
          </div>
        )}

        {/* Main Viewport */}
        <main className="relative size-full overflow-hidden">
          <MapStage
            ref={mapRef}
            entries={visibleEntries}
            hidden={tab !== "map"}
            onOpenEntry={(entry) => setDetailId(entry.id)}
            onSelectDate={(day) => {
              setSelectedDay(day)
              setTab("calendar")
            }}
            onDateChange={(day) => setMapDate(day)}
            onLevelChange={(lv) => setMapLevel(lv)}
          />

          {tab === "calendar" && (
            <CalendarView
              entries={visibleEntries}
              goals={data.goals}
              checkIns={data.checkIns}
              selectedDay={selectedDay}
              expanded={data.preferences?.calendarExpanded ?? false}
              showLunar={data.preferences?.showLunar ?? false}
              onSelectDay={setSelectedDay}
              onExpandedChange={(expanded) =>
                void persist((current) => ({
                  ...current,
                  preferences: { ...current.preferences, calendarExpanded: expanded },
                }))
              }
              onShowLunarChange={(showLunar) =>
                void persist((current) => ({
                  ...current,
                  preferences: { ...current.preferences, showLunar },
                }))
              }
              onOpenDetail={(id) => setDetailId(id)}
              onToggleDone={handleToggleDone}
              onQuickCheckIn={handleQuickCheckIn}
            />
          )}

          {tab === "goals" && (
            <GoalsView
              goals={data.goals}
              checkIns={data.checkIns}
              allEntries={data.entries}
              onNewGoal={() => {
                setEditingGoal(null)
                setGoalEditorOpen(true)
              }}
              onEditGoal={(goal) => {
                setEditingGoal(goal)
                setGoalEditorOpen(true)
              }}
              onToggleCheckIn={handleQuickCheckIn}
              onDetailedCheckIn={(goalId, date) => setCheckInEditor({ goalId, date })}
              onRestartGoal={handleRestartGoal}
            />
          )}

          {tab === "all" && (
            <AllView
              entries={visibleEntries}
              filter={filter}
              onFilterChange={setFilter}
              onOpenDetail={(id) => setDetailId(id)}
              onNewEntry={openNewEditor}
            />
          )}
        </main>

        {/* Bottom Floating Glass Dock: Map / Calendar / + / Goals / All */}
        <nav
          aria-label="主导航"
          className="glass-pill-surface fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 inline-flex h-15.5 -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1.5"
        >
          <button
            type="button"
            aria-current={tab === "map" ? "page" : undefined}
            onClick={() => setTab("map")}
            className={cn(
              "flex h-12 min-w-13.5 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3 text-xs font-semibold",
              tab === "map"
                ? "bg-(--brand)/12 text-(--brand)"
                : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            )}
          >
            <MapIcon className="size-4.5" />
            <span>地图</span>
          </button>

          <button
            type="button"
            aria-current={tab === "calendar" ? "page" : undefined}
            onClick={() => setTab("calendar")}
            className={cn(
              "flex h-12 min-w-13.5 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3 text-xs font-semibold",
              tab === "calendar"
                ? "bg-(--brand)/12 text-(--brand)"
                : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            )}
          >
            <CalendarDaysIcon className="size-4.5" />
            <span>日历</span>
          </button>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-lg"
                  aria-label="新建安排"
                  onClick={openNewEditor}
                  className="mx-0.5 size-11.5 rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90"
                />
              }
            >
              <PlusIcon className="size-5 stroke-[2.4]" />
            </TooltipTrigger>
            <TooltipContent side="top">新建安排</TooltipContent>
          </Tooltip>

          <button
            type="button"
            aria-current={tab === "goals" ? "page" : undefined}
            onClick={() => setTab("goals")}
            className={cn(
              "flex h-12 min-w-13.5 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3 text-xs font-semibold",
              tab === "goals"
                ? "bg-(--brand)/12 text-(--brand)"
                : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            )}
          >
            <TargetIcon className="size-4.5" />
            <span>目标</span>
          </button>

          <button
            type="button"
            aria-current={tab === "all" ? "page" : undefined}
            onClick={() => setTab("all")}
            className={cn(
              "flex h-12 min-w-13.5 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3 text-xs font-semibold",
              tab === "all"
                ? "bg-(--brand)/12 text-(--brand)"
                : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            )}
          >
            <LayoutGridIcon className="size-4.5" />
            <span>全部</span>
          </button>
        </nav>
      </div>

      {/* Entry Detail Dialog */}
      <EntryDetailDialog
        entry={activeDetailEntry}
        allEntries={visibleEntries}
        open={Boolean(activeDetailEntry)}
        onOpenChange={(open) => {
          if (!open) setDetailId(null)
        }}
        onToggleDone={handleToggleDone}
        onToggleSubtask={handleToggleSubtask}
        onAddSubtask={handleAddSubtask}
        onFocusOnMap={(entryId) => {
          setDetailId(null)
          setTab("map")
          requestAnimationFrame(() => mapRef.current?.focusEntry(entryId))
        }}
        onEdit={(entry) => {
          setDetailId(null)
          setEditingEntry(entry)
          setEditorOpen(true)
        }}
        onDelete={handleDeleteEntry}
      />

      {/* Entry Editor Dialog */}
      <EntryEditorDialog
        open={editorOpen}
        editingEntry={editingEntry}
        defaultDate={editorDefaultDate}
        defaultKind={editorDefaultKind}
        allEntries={data.entries}
        onOpenChange={(open) => {
          setEditorOpen(open)
          if (!open) setEditingEntry(null)
        }}
        onSave={handleSaveEntry}
        onDelete={handleDeleteEntry}
      />

      {/* Goal Editor Dialog */}
      <GoalEditorDialog
        open={goalEditorOpen}
        editingGoal={editingGoal}
        allEntries={data.entries}
        onOpenChange={(open) => {
          setGoalEditorOpen(open)
          if (!open) setEditingGoal(null)
        }}
        onSave={handleSaveGoal}
        onDelete={handleDeleteGoal}
      />

      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        theme={data.theme}
        onThemeChange={(theme) => {
          void persist((current) => ({ ...current, theme }))
        }}
        hasDemo={data.entries.some((entry) => entry.demo)}
        onToggleDemo={handleToggleDemo}
        onExportBackup={handleExportBackup}
        onImportFile={handleImportFile}
      />

      {checkInEditor && checkInGoal && (
        <GoalCheckInDialog
          key={`${checkInEditor.goalId}:${checkInEditor.date}`}
          goal={checkInGoal}
          initialDate={checkInEditor.date}
          checkIns={data.checkIns}
          onClose={() => setCheckInEditor(null)}
          onSave={(date, note, value) => updateCheckIn(checkInGoal.id, date, "edit", note, value)}
          onRemove={(date) => updateCheckIn(checkInGoal.id, date, "remove")}
        />
      )}

      <Dialog open={welcomeOpen} onOpenChange={(open) => { if (!open) void finishWelcome(true) }}>
        <DialogContent className="glass-panel-surface rounded-3xl" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>开始使用 TimeScape</DialogTitle>
            <DialogDescription>可以先看看示例日程，也可以从空日程开始。示例可随时在设置中加载或清除。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => void finishWelcome(true)}>体验示例</Button>
            <Button onClick={() => void finishWelcome(false)}>使用空日程</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Toaster theme={resolvedTheme} position="bottom-center" offset={88}
        mobileOffset={{ bottom: `calc(${tab === "map" ? "14rem" : "5.5rem"} + env(safe-area-inset-bottom))` }} />
    </TooltipProvider>
  )
}
