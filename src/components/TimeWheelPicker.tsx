import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"

const ITEM_HEIGHT = 36
const VISIBLE_COUNT = 5
const PAD_ITEMS = Math.floor(VISIBLE_COUNT / 2)

interface WheelColumnProps {
  values: string[]
  value: string
  label: string
  onChange: (next: string) => void
}

function WheelColumn({ values, value, label, onChange }: WheelColumnProps) {
  const listRef = useRef<HTMLDivElement>(null)
  const scrollTimer = useRef<number>(0)
  const isProgrammatic = useRef(false)

  const selectedIndex = Math.max(0, values.indexOf(value))

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const targetTop = selectedIndex * ITEM_HEIGHT
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      isProgrammatic.current = true
      el.scrollTo({ top: targetTop, behavior: "smooth" })
      window.setTimeout(() => {
        isProgrammatic.current = false
      }, 180)
    }
  }, [selectedIndex, values.length])

  const commitScroll = () => {
    const el = listRef.current
    if (!el) return
    const idx = Math.max(0, Math.min(values.length - 1, Math.round(el.scrollTop / ITEM_HEIGHT)))
    const next = values[idx]
    if (next && next !== value) onChange(next)
  }

  const handleScroll = () => {
    if (isProgrammatic.current) return
    window.clearTimeout(scrollTimer.current)
    scrollTimer.current = window.setTimeout(commitScroll, 80)
  }

  useEffect(() => () => window.clearTimeout(scrollTimer.current), [])

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={listRef}
        role="listbox"
        aria-label={label}
        onScroll={handleScroll}
        className="h-[180px] snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{
          paddingTop: `${PAD_ITEMS * ITEM_HEIGHT}px`,
          paddingBottom: `${PAD_ITEMS * ITEM_HEIGHT}px`,
        }}
      >
        {values.map((item, idx) => {
          const active = idx === selectedIndex
          return (
            <button
              key={item}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => {
                onChange(item)
                listRef.current?.scrollTo({
                  top: idx * ITEM_HEIGHT,
                  behavior: "smooth",
                })
              }}
              className={cn(
                "flex h-9 w-full snap-center items-center justify-center text-sm tabular-nums transition-all",
                active
                  ? "scale-105 font-bold text-foreground"
                  : "font-medium text-muted-foreground/60 hover:text-foreground/80"
              )}
            >
              {item}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function addMinutesToTime(time: string, deltaMinutes: number): string {
  const [h, m] = time.split(":").map(Number)
  const total = Math.max(0, Math.min(23 * 60 + 55, (h || 0) * 60 + (m || 0) + deltaMinutes))
  const nh = Math.floor(total / 60)
  const nm = total % 60
  return `${String(nh).padStart(2, "0")}:${String(nm).padStart(2, "0")}`
}

export interface TimeWheelPickerProps {
  mode: "single" | "range"
  singleLabel?: string
  startTime: string
  endTime: string
  sameDay: boolean
  onStartChange: (next: string) => void
  onEndChange: (next: string) => void
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"))
const MINUTES_5 = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"))
const MINUTES_1 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"))

export function TimeWheelPicker({
  mode,
  singleLabel = "截止时间",
  startTime,
  endTime,
  sameDay,
  onStartChange,
  onEndChange,
}: TimeWheelPickerProps) {
  const [activeTab, setActiveTab] = useState<"start" | "end">("start")
  const [precise, setPrecise] = useState(false)
  const [guardHint, setGuardHint] = useState("")

  const effectiveTab = mode === "single" ? "start" : activeTab
  const safeStart = /^\d{2}:\d{2}$/.test(startTime) ? startTime : "09:00"
  const safeEnd = /^\d{2}:\d{2}$/.test(endTime) ? endTime : ""

  const currentValue = effectiveTab === "start" ? safeStart : safeEnd || addMinutesToTime(safeStart, 60)
  const [curHour, curMin] = currentValue.split(":")

  const minuteValues = useMemo(() => {
    if (precise || Number(curMin) % 5 !== 0) return MINUTES_1
    return MINUTES_5
  }, [precise, curMin])

  const applyTime = (nextHour: string, nextMin: string) => {
    const next = `${nextHour}:${nextMin}`
    setGuardHint("")
    if (effectiveTab === "start") {
      onStartChange(next)
      if (mode === "range" && sameDay && safeEnd && safeEnd <= next) {
        const shifted = addMinutesToTime(next, 60)
        onEndChange(shifted)
        setGuardHint(`结束时间已自动顺延至 ${shifted}`)
      }
    } else {
      if (sameDay && next <= safeStart) {
        const shifted = addMinutesToTime(safeStart, 60)
        onEndChange(shifted)
        setGuardHint(`同日结束时间须晚于开始时间，已自动顺延至 ${shifted}`)
      } else {
        onEndChange(next)
      }
    }
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border-[0.5px] border-border/80 bg-muted/30 p-3">
      {/* Header tabs & precision toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {mode === "single" ? (
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <span>{singleLabel}</span>
            <span className="rounded-full bg-primary/12 px-2.5 py-0.5 font-bold text-primary tabular-nums">
              {safeStart}
            </span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1 rounded-full bg-background/85 p-0.5 border-[0.5px] border-border/70">
            <button
              type="button"
              onClick={() => setActiveTab("start")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition-colors tabular-nums",
                activeTab === "start"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              开始 {safeStart}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("end")
                if (!safeEnd) onEndChange(addMinutesToTime(safeStart, 60))
              }}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition-colors tabular-nums",
                activeTab === "end"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              结束 {safeEnd || "未设"}
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          {mode === "range" && safeEnd && (
            <button
              type="button"
              onClick={() => {
                onEndChange("")
                setActiveTab("start")
              }}
              className="rounded-full px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              清除结束
            </button>
          )}
          <button
            type="button"
            onClick={() => setPrecise((prev) => !prev)}
            className={cn(
              "rounded-full border-[0.5px] px-2.5 py-0.5 text-[11px] font-medium transition-colors",
              precise
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-background/70 text-muted-foreground hover:text-foreground"
            )}
          >
            {precise ? "1分精度" : "5分刻度"}
          </button>
        </div>
      </div>

      {/* Dual-column wheel */}
      <div className="relative flex items-center rounded-xl bg-background/90 px-4">
        {/* Center selection highlight band */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-3 top-1/2 h-9 -translate-y-1/2 rounded-xl bg-primary/10 ring-[0.5px] ring-primary/25"
        />
        {/* Top & bottom fade masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-14 rounded-t-xl bg-gradient-to-b from-background/95 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 rounded-b-xl bg-gradient-to-t from-background/95 to-transparent"
        />

        <WheelColumn
          label="小时"
          values={HOURS}
          value={curHour}
          onChange={(h) => applyTime(h, curMin)}
        />
        <span className="z-20 px-1 text-base font-bold text-foreground/70">:</span>
        <WheelColumn
          label="分钟"
          values={minuteValues}
          value={minuteValues.includes(curMin) ? curMin : minuteValues[0]}
          onChange={(m) => applyTime(curHour, m)}
        />
      </div>

      {guardHint && (
        <p className="text-[11px] font-medium text-primary">{guardHint}</p>
      )}
    </div>
  )
}
