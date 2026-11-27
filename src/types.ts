import type { ComponentType } from "react"
import {
  BookOpenIcon,
  CalendarIcon,
  CheckCircle2Icon,
  Code2Icon,
  CompassIcon,
  DumbbellIcon,
  GraduationCapIcon,
  HeartIcon,
  InfoIcon,
  MusicIcon,
  PenToolIcon,
  SparklesIcon,
  SunriseIcon,
  TargetIcon,
} from "lucide-react"

export type EntryKind = "event" | "task" | "notice"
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
export type ViewTab = "map" | "calendar" | "goals" | "all"
export type FilterKind = "all" | EntryKind

export interface EntryOwner {
  ownerId: string
  ownerName?: string
  ownerAvatar?: string
  calendarId?: string
  visibility?: "private" | "shared"
  source: "local" | "synced"
  readOnly?: boolean
}

export interface SubtaskItem {
  id: string
  text: string
  done: boolean
}

export interface ScheduleEntry extends EntryOwner {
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
  location?: string
  note?: string
  demo?: boolean
}

export type GoalRuleType = "total_count" | "total_duration" | "weekly_freq"
export type GoalIconKey =
  | "target"
  | "book"
  | "dumbbell"
  | "sunrise"
  | "pen"
  | "code"
  | "music"
  | "heart"
export type GoalStatus = "active" | "completed" | "archived"

export interface Goal extends EntryOwner {
  id: string
  title: string
  category: EntryCategory
  icon: GoalIconKey
  color: PastelColor
  ruleType: GoalRuleType
  targetValue: number
  weeklyTarget?: number
  linkedEntryId?: string
  startDate: string
  deadlineDate?: string
  status: GoalStatus
  completedAt?: string
  createdAt?: string
  showOnCalendar?: boolean
}

export interface GoalCheckIn {
  id: string
  goalId: string
  date: string
  createdAt: string
  note?: string
  value?: number
}

export interface SchedulePreferences {
  showLunar: boolean
  calendarExpanded: boolean
}

export interface ScheduleData {
  schemaVersion: number
  theme: "light" | "dark" | "system"
  entries: ScheduleEntry[]
  goals: Goal[]
  checkIns: GoalCheckIn[]
  preferences: SchedulePreferences
}

export interface SharedMember {
  id: string
  name: string
  avatar: string
  color: PastelColor
  role?: string
}

export interface SharedSpace {
  id: string
  name: string
  description: string
  members: SharedMember[]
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
  {
    label: string
    shortLabel: string
    placeholder: string
    icon: ComponentType<{ className?: string; "data-icon"?: string }>
  }
> = {
  event: {
    label: "日程",
    shortLabel: "日程",
    placeholder: "例如：英语六级考试 / 高数期中",
    icon: CalendarIcon,
  },
  task: {
    label: "待办",
    shortLabel: "待办",
    placeholder: "例如：交实验报告 / 背单词 80 个",
    icon: CheckCircle2Icon,
  },
  notice: {
    label: "仅知晓",
    shortLabel: "仅知晓",
    placeholder: "例如：校运会 / 查分日",
    icon: InfoIcon,
  },
}

// Single source of truth shared between top filter bars and the entry editor form.
export const KIND_OPTIONS: { value: EntryKind; label: string }[] = [
  { value: "event", label: KIND_META.event.label },
  { value: "task", label: KIND_META.task.label },
  { value: "notice", label: KIND_META.notice.label },
]

export const FILTER_KIND_OPTIONS: { value: FilterKind; label: string }[] = [
  { value: "all", label: "全部" },
  ...KIND_OPTIONS,
]

export const CATEGORY_OPTIONS: { value: EntryCategory; label: string }[] = [
  { value: "备考", label: "备考" },
  { value: "课程", label: "课程" },
  { value: "校园", label: "校园" },
  { value: "生活", label: "生活" },
]

export const CATEGORY_ICONS: Record<
  EntryCategory,
  ComponentType<{ className?: string; "data-icon"?: string }>
> = {
  备考: GraduationCapIcon,
  课程: BookOpenIcon,
  校园: CompassIcon,
  生活: SparklesIcon,
}

export const GOAL_ICON_META: Record<
  GoalIconKey,
  { label: string; icon: ComponentType<{ className?: string }> }
> = {
  target: { label: "目标", icon: TargetIcon },
  book: { label: "阅读学习", icon: BookOpenIcon },
  dumbbell: { label: "运动健身", icon: DumbbellIcon },
  sunrise: { label: "早起习惯", icon: SunriseIcon },
  pen: { label: "写作刷题", icon: PenToolIcon },
  code: { label: "编程算法", icon: Code2Icon },
  music: { label: "音乐艺术", icon: MusicIcon },
  heart: { label: "身心健康", icon: HeartIcon },
}
