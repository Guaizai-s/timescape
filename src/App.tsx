import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { toast } from "sonner"
import {
  AlertCircleIcon,
  CalendarDaysIcon,
  SettingsIcon,
  LayoutGridIcon,
  MapIcon,
  PlusIcon,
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
import { SettingsDialog } from "@/components/SettingsDialog"
import { AllView } from "@/components/AllView"
import { EntryDetailDialog } from "@/components/EntryDetailDialog"
import { EntryEditorDialog } from "@/components/EntryEditorDialog"
import { MapStage, type MapStageHandle } from "@/components/MapStage"
import { TodayView } from "@/components/TodayView"
import {
  loadSchedule,
  normalizeEntry,
  normalizeSchedule,
  saveSchedule,
  STORAGE_KEY,
} from "@/data/repository.js"
import { dateKey, exampleEntries, isMilestoneEntry } from "@/schedule.js"
import type {
  FilterKind,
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

export function App() {
  const initialLoad = useMemo(() => {
    try {
      return {
        data: loadSchedule(dateKey()) as ScheduleData,
        readError: false,
      }
    } catch {
      return {
        data: normalizeSchedule({ entries: [], theme: "system" }) as ScheduleData,
        readError: true,
      }
    }
  }, [])

  const [data, setData] = useState<ScheduleData>(initialLoad.data)
  const [storageReadError] = useState<boolean>(initialLoad.readError)

  const [tab, setTab] = useState<ViewTab>("map")
  const [selectedDay, setSelectedDay] = useState<string>(() => dateKey())
  const [mapDate, setMapDate] = useState<string>(() => dateKey())
  const [mapLevel, setMapLevel] = useState<ZoomLevel>("year")
  const [filter, setFilter] = useState<FilterKind>("all")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [resolvedTheme, setResolvedTheme] = useState<"light" | "dark">("light")

  const [detailId, setDetailId] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState<boolean>(false)
  const [editingEntry, setEditingEntry] = useState<ScheduleEntry | null>(null)

  const mapRef = useRef<MapStageHandle>(null)

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const applyTheme = () => {
      const dark = data.theme === "dark" || (data.theme === "system" && media.matches)
      document.documentElement.classList.toggle("dark", dark)
      document.documentElement.style.colorScheme = dark ? "dark" : "light"
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(document.documentElement).getPropertyValue("--gray-1").trim())
      setResolvedTheme(dark ? "dark" : "light")
    }
    applyTheme()
    media.addEventListener("change", applyTheme)
    return () => media.removeEventListener("change", applyTheme)
  }, [data.theme])

  const persist = (next: ScheduleData): boolean => {
    if (storageReadError) {
      toast.error("现有存储存在读取异常，请先导出备份后再试。")
      return false
    }
    try {
      const saved = saveSchedule(next) as ScheduleData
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

  const handleToggleDone = (entry: ScheduleEntry) => {
    const previousDone = entry.done
    const nextDone = !previousDone
    const updated = data.entries.map((item) =>
      item.id === entry.id ? { ...item, done: nextDone } : item
    )
    if (!persist({ ...data, entries: updated })) return

    toast(nextDone ? `已完成「${entry.title}」` : `已恢复「${entry.title}」`, {
      action: {
        label: "撤销",
        onClick: () => {
          setData((curr) => {
            const restored = {
              ...curr,
              entries: curr.entries.map((item) =>
                item.id === entry.id ? { ...item, done: previousDone } : item
              ),
            }
            try {
              return saveSchedule(restored) as ScheduleData
            } catch {
              return curr
            }
          })
        },
      },
    })
  }

  const handleToggleSubtask = (entryId: string, subtaskId: string) => {
    const updated = data.entries.map((item) => {
      if (item.id !== entryId) return item
      return {
        ...item,
        subtasks: (item.subtasks || []).map((s) =>
          s.id === subtaskId ? { ...s, done: !s.done } : s
        ),
      }
    })
    persist({ ...data, entries: updated })
  }

  const handleAddSubtask = (entryId: string, text: string) => {
    const updated = data.entries.map((item) => {
      if (item.id !== entryId) return item
      const nextSubs = [
        ...(item.subtasks || []),
        { id: makeId("sub"), text, done: false },
      ]
      return normalizeEntry({ ...item, subtasks: nextSubs }) as ScheduleEntry
    })
    persist({ ...data, entries: updated })
  }

  const handleSaveEntry = (entry: ScheduleEntry, isEdit: boolean) => {
    const canBeLinked = entry.kind === "event" || isMilestoneEntry(entry)
    const nextEntries = isEdit
      ? data.entries.map((item) => {
          if (item.id === entry.id) return entry
          return !canBeLinked && item.linkId === entry.id
            ? { ...item, linkId: "" }
            : item
        })
      : [...data.entries, entry]

    if (!persist({ ...data, entries: nextEntries })) return

    setSelectedDay(entry.date)
    setMapDate(entry.date)
    setEditorOpen(false)
    setEditingEntry(null)
    toast.success(isEdit ? "安排已更新" : "已添加新安排")

    if (tab === "map") {
      requestAnimationFrame(() => mapRef.current?.focusEntry(entry.id))
    }
  }

  const handleDeleteEntry = (id: string) => {
    const deleted = data.entries.find((item) => item.id === id)
    if (!deleted) return
    const linkedChildIds = new Set(
      data.entries.filter((item) => item.linkId === id).map((item) => item.id)
    )
    const remaining = withoutEntries(data.entries, new Set([id]))
    if (!persist({ ...data, entries: remaining })) return

    setDetailId((curr) => (curr === id ? null : curr))
    setEditorOpen(false)
    setEditingEntry(null)

    toast(`已删除「${deleted.title}」`, {
      action: {
        label: "撤销",
        onClick: () => {
          setData((curr) => {
            if (curr.entries.some((e) => e.id === deleted.id)) return curr
            const reattached = curr.entries.map((item) =>
              linkedChildIds.has(item.id) && !item.linkId
                ? { ...item, linkId: deleted.id }
                : item
            )
            try {
              return saveSchedule({
                ...curr,
                entries: [...reattached, deleted],
              }) as ScheduleData
            } catch {
              return curr
            }
          })
          toast.success("已恢复删除的安排")
        },
      },
    })
  }

  const handleToggleDemo = () => {
    const demoIds = new Set(
      data.entries.filter((e) => e.demo).map((e) => e.id)
    )
    const nextEntries = demoIds.size
      ? withoutEntries(data.entries, demoIds)
      : [
          ...data.entries,
          ...(exampleEntries(dateKey()) as ScheduleEntry[]).filter(
            (demo) => !data.entries.some((e) => e.id === demo.id)
          ),
        ]
    if (persist({ ...data, entries: nextEntries })) {
      toast.success(demoIds.size ? "已清除示例日程" : "已载入示例日程")
    }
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
      toast.success("已导出备份")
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
      const existing = new Set(data.entries.map((e) => e.id))
      const added = imported.entries.filter((e) => !existing.has(e.id))
      if (!added.length) {
        toast.info("没有新增安排，同编号记录已保留")
        return
      }
      const addedIds = new Set(added.map((e) => e.id))
      if (persist({ ...data, entries: [...data.entries, ...added] })) {
        toast(`已导入 ${added.length} 项安排`, {
          action: {
            label: "撤销",
            onClick: () => {
              setData((curr) => {
                try {
                  return saveSchedule({
                    ...curr,
                    entries: withoutEntries(curr.entries, addedIds),
                  }) as ScheduleData
                } catch {
                  return curr
                }
              })
              toast.success("已撤销导入")
            },
          },
        })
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
    () => (detailId ? data.entries.find((e) => e.id === detailId) || null : null),
    [data.entries, detailId]
  )

  const openNewEditor = () => {
    setEditingEntry(null)
    setEditorOpen(true)
  }

  return (
    <TooltipProvider delay={180}>
      <div className="ambient-stage" aria-hidden="true"><div className="ambient-grid" /></div>

      {/* 100dvh Zero-Scroll Application Shell */}
      <div className="relative z-10 h-dvh w-full overflow-hidden">
        {/* Single-Row 48px Floating Glass Top Bar */}
        <header
          aria-label="顶栏导航"
          className="pointer-events-none fixed inset-x-3 top-[max(0.65rem,env(safe-area-inset-top))] z-30 grid h-12 grid-cols-[1fr_auto_1fr] items-center gap-2"
        >
          <div aria-hidden="true" />

          {/* Center: 4-Segment Zoom ToggleGroup in Map View, or Page Title Pill */}
          <div className="justify-self-center">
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
            ) : (
              <div className="glass-pill-surface pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-foreground">
                {tab === "today" ? (
                  <>
                    <CalendarDaysIcon className="size-3.5 text-(--brand)" />
                    <span>当日日程</span>
                  </>
                ) : (
                  <>
                    <LayoutGridIcon className="size-3.5 text-(--brand)" />
                    <span>全部日程</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: One-Click Today Reset Button */}
          <div className="justify-self-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setSettingsOpen(true)}
              aria-label="设置"
              className="glass-pill-surface pointer-events-auto h-10 rounded-full px-3.5 text-xs font-semibold"
            >
              <SettingsIcon data-icon="inline-start" />
              设置
            </Button>
          </div>
        </header>

        {/* Storage Read Warning Banner */}
        {storageReadError && (
          <div className="fixed top-16 left-1/2 z-40 w-[min(92vw,30rem)] -translate-x-1/2">
            <Alert variant="destructive" className="glass-panel-surface rounded-2xl">
              <AlertCircleIcon />
              <AlertTitle>本地存储数据读取失败</AlertTitle>
              <AlertDescription>
                请在设置中导出备份后恢复数据。
              </AlertDescription>
            </Alert>
          </div>
        )}

        {/* Main Viewport */}
        <main className="relative size-full overflow-hidden">
          <MapStage
            ref={mapRef}
            entries={data.entries}
            hidden={tab !== "map"}
            onOpenEntry={(entry) => setDetailId(entry.id)}
            onSelectDate={(day) => {
              setSelectedDay(day)
              setTab("today")
            }}
            onDateChange={(day) => setMapDate(day)}
            onLevelChange={(lv) => setMapLevel(lv)}
          />

          {tab === "today" && (
            <TodayView
              entries={data.entries}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              onOpenDetail={(id) => setDetailId(id)}
              onToggleDone={handleToggleDone}
              onNewEntry={openNewEditor}
            />
          )}

          {tab === "all" && (
            <AllView
              entries={data.entries}
              filter={filter}
              onFilterChange={setFilter}
              onOpenDetail={(id) => setDetailId(id)}
              onNewEntry={openNewEditor}
            />
          )}
        </main>

        {/* Bottom Floating Glass Dock */}
        <nav
          aria-label="主导航"
          className="glass-pill-surface fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-30 inline-flex h-15.5 -translate-x-1/2 items-center gap-1.5 rounded-full px-2.5 py-1.5"
        >
          <button
            type="button"
            aria-current={tab === "map" ? "page" : undefined}
            onClick={() => setTab("map")}
            className={cn(
              "flex h-12 min-w-15.5 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3.5 text-xs font-semibold  ",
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
            aria-current={tab === "today" ? "page" : undefined}
            onClick={() => setTab("today")}
            className={cn(
              "flex h-12 min-w-15.5 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3.5 text-xs font-semibold  ",
              tab === "today"
                ? "bg-(--brand)/12 text-(--brand)"
                : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
            )}
          >
            <CalendarDaysIcon className="size-4.5" />
            <span>今日</span>
          </button>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  size="icon-lg"
                  aria-label="新建安排"
                  onClick={openNewEditor}
                  className="mx-0.5 size-11.5 rounded-full bg-primary text-primary-foreground shadow-lg   hover:bg-primary/90 "
                />
              }
            >
              <PlusIcon className="size-5 stroke-[2.4]" />
            </TooltipTrigger>
            <TooltipContent side="top">新建安排</TooltipContent>
          </Tooltip>

          <button
            type="button"
            aria-current={tab === "all" ? "page" : undefined}
            onClick={() => setTab("all")}
            className={cn(
              "flex h-12 min-w-15.5 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full px-3.5 text-xs font-semibold  ",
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

      {/* Frosted Glass Detail Dialog */}
      <EntryDetailDialog
        entry={activeDetailEntry}
        allEntries={data.entries}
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

      {/* Frosted Glass Editor Dialog */}
      <EntryEditorDialog
        open={editorOpen}
        editingEntry={editingEntry}
        defaultDate={tab === "today" ? selectedDay : mapDate}
        allEntries={data.entries}
        onOpenChange={(open) => {
          setEditorOpen(open)
          if (!open) setEditingEntry(null)
        }}
        onSave={handleSaveEntry}
        onDelete={handleDeleteEntry}
      />

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen}
        theme={data.theme} onThemeChange={(theme) => { persist({ ...data, theme }) }}
        hasDemo={data.entries.some((entry) => entry.demo)} onToggleDemo={handleToggleDemo}
        onExportBackup={handleExportBackup} onImportFile={handleImportFile} />

      {/* Sonner Toast with Undo Action */}
      <Toaster theme={resolvedTheme} position="bottom-center" offset={88} />
    </TooltipProvider>
  )
}
