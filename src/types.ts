import type { ComponentType } from "react"
import {
  BookOpenIcon,
  CalendarIcon,
  CheckCircle2Icon,
  CompassIcon,
  FlagIcon,
  GraduationCapIcon,
  InfoIcon,
  SparklesIcon,
} from "lucide-react"

export type EntryKind = "event" | "milestone" | "task" | "notice"
export type EntryCategory = "备考" | "课程" | "校园" | "生活"
export type PastelColor =
  | "purple"
  | "blue"
  | "pink"
  | "yellow"
  | "green"
  | "orange"
  | "cyan"
  | "indigo"
  | "white"

export type ZoomLevel = "week" | "month" | "quarter" | "year"
export type ViewTab = "map" | "today" | "all"
export type FilterKind = "all" | "milestone" | "event" | "task" | "notice"

export interface SubtaskItem {
  id: string
  text: string
  done: boolean
}

export interface ScheduleEntry {
  id: string
  title: string
  kind: EntryKind
  isMilestone?: boolean
  category: EntryCategory
  color: PastelColor
  date: string
  endDate: string
  allDay: boolean
  start: string
  end: string
  prepDays: number
  subtasks: SubtaskItem[]
  linkId: string
  done: boolean
  demo?: boolean
}

export interface ScheduleData {
  schemaVersion: number
  theme: "light" | "dark" | "system"
  entries: ScheduleEntry[]
}

export const COLOR_META: Record<PastelColor, { label: string }> = {
  purple: { label: "紫色" },
  blue: { label: "蓝色" },
  pink: { label: "粉色" },
  yellow: { label: "黄色" },
  green: { label: "绿色" },
  orange: { label: "橙色" },
  cyan: { label: "青色" },
  indigo: { label: "靛色" },
  white: { label: "灰色" },
}

export const KIND_META: Record<
  EntryKind,
  { label: string; shortLabel: string; icon: ComponentType<{ className?: string; "data-icon"?: string }> }
> = {
  event: { label: "日程", shortLabel: "日程", icon: CalendarIcon },
  milestone: { label: "考试 / 比赛", shortLabel: "考试 / 比赛", icon: FlagIcon },
  task: { label: "待办事项", shortLabel: "待办", icon: CheckCircle2Icon },
  notice: { label: "提醒", shortLabel: "提醒", icon: InfoIcon },
}

export const CATEGORY_ICONS: Record<
  EntryCategory,
  ComponentType<{ className?: string; "data-icon"?: string }>
> = {
  备考: GraduationCapIcon,
  课程: BookOpenIcon,
  校园: CompassIcon,
  生活: SparklesIcon,
}
