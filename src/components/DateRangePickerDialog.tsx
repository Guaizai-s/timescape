import { useEffect, useMemo, useRef, useState } from "react"
import { cn } from "cn"
import { CalendarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { addDays, dateKey, displayDate, isDateKey } from "@/schedule.js"

const WEEKDAY_HEADERS = ["日", "一", "二", "三", "四", "五", "六"]

interface MonthGrid {
  year: number
  month: number // 1..12
  label: string
  days: (string | null)[]
}

function buildMonthGrid(year: number, month: number): MonthGrid {
  const first = new Date(Date.UTC(year, month - 1, 1))
  const startWeekday = first.getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const days: (string | null)[] = []
  for (let i = 0; i < startWeekday; i++) days.push(null)
  const ym = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(`${ym}-${String(d).padStart(2, "0")}`)
  }
  return {
    year,
    month,
    label: `${year}年${month}月`,
    days,
  }
}

export interface DateRangePickerDialogProps {
  open: boolean
  mode: "single" | "range"
  startDate: string
  endDate: string
  onOpenChange: (open: boolean) => void
  onConfirm: (startDate: string, endDate: string) => void
}

export function DateRangePickerDialog({
  open,
  mode,
  startDate,
  endDate,
  onOpenChange,
  onConfirm,
}: DateRangePickerDialogProps) {
  const today = dateKey()
  const [draftStart, setDraftStart] = useState(startDate || today)
  const [draftEnd, setDraftEnd] = useState(endDate || startDate || today)
  // Tracks whether the user just clicked a start date and is optionally choosing a range end.
  const [pickingRangeEnd, setPickingRangeEnd] = useState(false)
  const [monthWindow, setMonthWindow] = useState({ before: 2, after: 14 })

  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const validStart = isDateKey(startDate) ? startDate : today
    const validEnd = isDateKey(endDate) && endDate >= validStart ? endDate : validStart
    setDraftStart(validStart)
    setDraftEnd(mode === "single" ? validStart : validEnd)
    setPickingRangeEnd(false)
    setMonthWindow({ before: 2, after: 14 })
  }, [open, startDate, endDate, mode, today])

  const anchorYM = useMemo(() => {
    const base = isDateKey(draftStart) ? draftStart : today
    const [y, m] = base.split("-").map(Number)
    return y * 12 + (m - 1)
  }, [draftStart, today])

  const months = useMemo(() => {
    const list: MonthGrid[] = []
    for (let offset = -monthWindow.before; offset <= monthWindow.after; offset++) {
      const idx = anchorYM + offset
      const y = Math.floor(idx / 12)
      const m = (idx % 12) + 1
      if (y >= 1 && y <= 9999) list.push(buildMonthGrid(y, m))
    }
    return list
  }, [anchorYM, monthWindow])

  // Scroll the selected month into view when opened
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      const target = scrollRef.current?.querySelector<HTMLElement>(
        `[data-month="${draftStart.slice(0, 7)}"]`
      )
      target?.scrollIntoView({ block: "start" })
    }, 30)
    return () => window.clearTimeout(timer)
  }, [open])

  const handleDayClick = (day: string) => {
    if (mode === "single") {
      setDraftStart(day)
      setDraftEnd(day)
      setPickingRangeEnd(false)
      return
    }

    if (!pickingRangeEnd) {
      // Fresh single-day selection (immediately confirmable!)
      setDraftStart(day)
      setDraftEnd(day)
      setPickingRangeEnd(true)
      return
    }

    if (day > draftStart) {
      // Complete range [draftStart, day]
      setDraftEnd(day)
      setPickingRangeEnd(false)
    } else if (day < draftStart) {
      // Clicking an earlier date resets the start
      setDraftStart(day)
      setDraftEnd(day)
      setPickingRangeEnd(true)
    } else {
      // Clicking the same date keeps single-day
      setDraftEnd(day)
      setPickingRangeEnd(false)
    }
  }

  const isSingleDay = !draftEnd || draftEnd === draftStart
  const refYear = today.slice(0, 4)
  const summaryText = isSingleDay
    ? `${draftStart}（单日）`
    : `${displayDate(draftStart, false, refYear)} – ${displayDate(draftEnd, false, refYear)}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass-panel-surface flex max-h-[86dvh] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-md">
        <DialogHeader className="border-b-[0.5px] px-5 pt-4 pb-3">
          <DialogTitle className="flex items-center gap-2 text-sm font-bold">
            <CalendarIcon className="size-4 text-primary" />
            <span>{mode === "single" ? "选择截止日期" : "选择日期"}</span>
          </DialogTitle>
          <p className="text-xs font-medium text-muted-foreground tabular-nums">
            {summaryText}
            {mode === "range" && pickingRangeEnd && (
              <span className="ml-1.5 text-primary">· 可直接确定，或再点结束日</span>
            )}
          </p>
        </DialogHeader>

        {/* Sticky weekday header */}
        <div className="grid grid-cols-7 border-b-[0.5px] bg-muted/35 px-4 py-2 text-center text-[11px] font-semibold text-muted-foreground">
          {WEEKDAY_HEADERS.map((wd) => (
            <span key={wd}>{wd}</span>
          ))}
        </div>

        {/* Continuous vertically scrollable months */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 py-3"
        >
          <div className="mb-3 flex justify-center">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="rounded-full text-xs text-muted-foreground"
              onClick={() =>
                setMonthWindow((w) => ({ ...w, before: w.before + 6 }))
              }
            >
              加载更早月份
            </Button>
          </div>

          <div className="flex flex-col gap-6">
            {months.map((month) => {
              const ym = `${String(month.year).padStart(4, "0")}-${String(month.month).padStart(2, "0")}`
              return (
                <div key={ym} data-month={ym} className="flex flex-col gap-2">
                  <h3 className="px-1 text-xs font-bold tracking-tight text-foreground tabular-nums">
                    {month.label}
                  </h3>
                  <div className="grid grid-cols-7 gap-y-1">
                    {month.days.map((day, idx) => {
                      if (!day) return <span key={`pad-${ym}-${idx}`} className="h-10" />
                      const isStart = day === draftStart
                      const isEnd = day === draftEnd
                      const isEndpoint = isStart || isEnd
                      const inRange =
                        !isSingleDay && day > draftStart && day < draftEnd
                      const isToday = day === today

                      return (
                        <div
                          key={day}
                          className={cn(
                            "relative flex h-10 items-center justify-center",
                            inRange && "bg-primary/12",
                            !isSingleDay && isStart && "rounded-l-full bg-gradient-to-r from-transparent from-50% to-primary/12 to-50%",
                            !isSingleDay && isEnd && "rounded-r-full bg-gradient-to-l from-transparent from-50% to-primary/12 to-50%"
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => handleDayClick(day)}
                            aria-pressed={isEndpoint}
                            aria-label={day}
                            className={cn(
                              "relative z-10 flex size-9 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors",
                              isEndpoint
                                ? "bg-foreground text-background shadow-xs"
                                : inRange
                                  ? "text-foreground hover:bg-primary/20"
                                  : "text-foreground hover:bg-muted",
                              isToday && !isEndpoint && "ring-1 ring-primary text-primary"
                            )}
                          >
                            {Number(day.slice(-2))}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>

          <div className="mt-4 flex justify-center">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="rounded-full text-xs text-muted-foreground"
              onClick={() =>
                setMonthWindow((w) => ({ ...w, after: w.after + 6 }))
              }
            >
              加载更多月份
            </Button>
          </div>
        </div>

        {/* Quick capsules + persistent action bar */}
        <div className="border-t-[0.5px] bg-muted/35 px-4 pt-2.5 pb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDraftStart(today)
                setDraftEnd(today)
                setPickingRangeEnd(false)
              }}
              className="rounded-full border-[0.5px] border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent"
            >
              今天
            </button>
            <button
              type="button"
              onClick={() => {
                const tmr = addDays(today, 1)
                setDraftStart(tmr)
                setDraftEnd(tmr)
                setPickingRangeEnd(false)
              }}
              className="rounded-full border-[0.5px] border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent"
            >
              明天
            </button>
            {mode === "range" && !isSingleDay && (
              <button
                type="button"
                onClick={() => {
                  setDraftEnd(draftStart)
                  setPickingRangeEnd(false)
                }}
                className="rounded-full border-[0.5px] border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent"
              >
                仅当日
              </button>
            )}
          </div>
        </div>

        <DialogFooter className="m-0 flex-row items-center justify-between gap-2 rounded-none border-t-[0.5px] bg-muted/50 px-5 py-3 sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="rounded-full"
            onClick={() => {
              setDraftStart(today)
              setDraftEnd(today)
              setPickingRangeEnd(false)
            }}
          >
            重置
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-full px-6"
            onClick={() => {
              onConfirm(draftStart, mode === "single" ? draftStart : draftEnd || draftStart)
              onOpenChange(false)
            }}
          >
            确定
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
