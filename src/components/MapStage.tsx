import { forwardRef, useEffect, useImperativeHandle, useRef } from "react"
import { MinusIcon, PlusIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { ScheduleMap } from "@/map/controller.js"
import type { ScheduleEntry, ZoomLevel } from "@/types"

export interface MapStageHandle {
  setPresetLevel: (level: ZoomLevel) => void
  goToday: () => void
  focusEntry: (id: string) => void
}

interface MapStageProps {
  entries: ScheduleEntry[]
  hidden?: boolean
  onOpenEntry: (entry: ScheduleEntry) => void
  onSelectDate: (date: string) => void
  onDateChange: (date: string) => void
  onLevelChange: (level: ZoomLevel) => void
}

export const MapStage = forwardRef<MapStageHandle, MapStageProps>(function MapStage(
  { entries, hidden, onOpenEntry, onSelectDate, onDateChange, onLevelChange },
  ref
) {
  const panelRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<InstanceType<typeof ScheduleMap> | null>(null)
  const callbacksRef = useRef({ onOpenEntry, onSelectDate, onDateChange, onLevelChange })
  callbacksRef.current = { onOpenEntry, onSelectDate, onDateChange, onLevelChange }

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const instance = new ScheduleMap(panel, {
      onOpenEntry: (entry: ScheduleEntry) => callbacksRef.current.onOpenEntry(entry),
      onSelectDate: (date: string) => callbacksRef.current.onSelectDate(date),
      onDateChange: (date: string) => callbacksRef.current.onDateChange(date),
      onLevelChange: (level: ZoomLevel) => callbacksRef.current.onLevelChange(level),
    })
    mapRef.current = instance
    instance.update(entries)
    return () => {
      instance.destroy()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!hidden) {
      mapRef.current?.update(entries)
    }
  }, [entries, hidden])

  useImperativeHandle(ref, () => ({
    setPresetLevel: (level: ZoomLevel) => mapRef.current?.setPresetLevel(level),
    goToday: () => mapRef.current?.goToday(),
    focusEntry: (id: string) => mapRef.current?.focusEntry(id),
  }))

  return (
    <section
      aria-label="跨年日程地图"
      hidden={hidden}
      className="relative size-full overflow-hidden"
    >
      <div ref={panelRef} id="map-panel" className="relative size-full overflow-hidden">
        <div
          id="schedule-map"
          className="schedule-map"
          role="region"
          aria-label="日程地图"
          aria-describedby="map-help"
          tabIndex={0}
        />

        <div
          role="group"
          aria-label="地图操作"
          className="fixed right-3.5 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-20 flex touch-manipulation flex-col gap-2"
        >
          <Button type="button" variant="outline" size="icon" aria-label="回到今天"
            className="glass-pill-surface size-9 rounded-full text-[11px]"
            onPointerUp={(event) => {
              if (event.pointerType !== "touch") return
              const bounds = event.currentTarget.getBoundingClientRect()
              if (event.clientX >= bounds.left && event.clientX <= bounds.right &&
                event.clientY >= bounds.top && event.clientY <= bounds.bottom) mapRef.current?.goToday()
            }}
            onClick={(event) => {
              // A touch after panning can deliver pointerup without a click.
              if (event.detail && "pointerType" in event.nativeEvent && event.nativeEvent.pointerType === "touch") return
              mapRef.current?.goToday()
            }}>
            今天
          </Button>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  id="map-zoom-in"
                  variant="outline"
                  size="icon"
                  aria-label="放大地图"
                  className="glass-pill-surface size-9 rounded-full"
                />
              }
            >
              <PlusIcon />
            </TooltipTrigger>
            <TooltipContent side="left">放大地图</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  id="map-zoom-out"
                  variant="outline"
                  size="icon"
                  aria-label="缩小地图"
                  className="glass-pill-surface size-9 rounded-full"
                />
              }
            >
              <MinusIcon />
            </TooltipTrigger>
            <TooltipContent side="left">缩小地图</TooltipContent>
          </Tooltip>
        </div>

        <p id="map-help" className="sr-only">
          拖动平移，滚轮或双指缩放。顶栏切换周、月、季、年；点击安排查看详情，点击日期查看当天日程。
        </p>
      </div>
    </section>
  )
})
