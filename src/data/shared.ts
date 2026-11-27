import { normalizeEntry } from "@/data/repository.js"
import { addDays } from "@/schedule.js"
import type { ScheduleEntry, SharedSpace } from "@/types"

export const PERSONAL_SPACE_ID = "personal"
export const DEMO_SHARED_SPACE_ID = "study-group-1"

export const SHARED_SPACES: SharedSpace[] = [
  {
    id: PERSONAL_SPACE_ID,
    name: "我的日程",
    description: "仅查看与编辑自己的本地安排",
    members: [
      { id: "self", name: "我", avatar: "我", color: "purple", role: "本人" },
    ],
  },
  {
    id: DEMO_SHARED_SPACE_ID,
    name: "学习搭子 · 4人共享",
    description: "多人共享视图预览（他人日程为只读态）",
    members: [
      { id: "self", name: "我", avatar: "我", color: "purple", role: "本人" },
      { id: "peer-lin", name: "林屿", avatar: "林", color: "blue", role: "六级搭子" },
      { id: "peer-zhou", name: "周禾", avatar: "周", color: "green", role: "高数同组" },
      { id: "peer-chen", name: "陈墨", avatar: "陈", color: "orange", role: "建模队友" },
    ],
  },
]

export function getSharedDemoEntries(today: string): ScheduleEntry[] {
  const raw = [
    {
      id: "shared-lin-1",
      title: "英语六级听力模考",
      kind: "event",
      category: "备考",
      color: "blue",
      date: today,
      endDate: today,
      allDay: false,
      start: "10:00",
      end: "11:30",
      location: "图书馆四楼自习区",
      ownerId: "peer-lin",
      ownerName: "林屿",
      ownerAvatar: "林",
      calendarId: DEMO_SHARED_SPACE_ID,
      visibility: "shared",
      source: "synced",
      readOnly: true,
    },
    {
      id: "shared-zhou-1",
      title: "提交高数习题集第5章",
      kind: "task",
      category: "课程",
      color: "green",
      date: addDays(today, 1),
      endDate: addDays(today, 1),
      allDay: false,
      start: "18:00",
      end: "",
      ownerId: "peer-zhou",
      ownerName: "周禾",
      ownerAvatar: "周",
      calendarId: DEMO_SHARED_SPACE_ID,
      visibility: "shared",
      source: "synced",
      readOnly: true,
    },
    {
      id: "shared-chen-1",
      title: "数模论文排版与图表评审",
      kind: "event",
      category: "备考",
      color: "orange",
      date: addDays(today, 2),
      endDate: addDays(today, 2),
      allDay: false,
      start: "14:00",
      end: "16:00",
      location: "科创中心 B204",
      ownerId: "peer-chen",
      ownerName: "陈墨",
      ownerAvatar: "陈",
      calendarId: DEMO_SHARED_SPACE_ID,
      visibility: "shared",
      source: "synced",
      readOnly: true,
    },
    {
      id: "shared-lin-2",
      title: "四六级准考证打印开放",
      kind: "notice",
      category: "备考",
      color: "cyan",
      date: addDays(today, 4),
      endDate: addDays(today, 4),
      allDay: false,
      start: "09:00",
      end: "",
      ownerId: "peer-lin",
      ownerName: "林屿",
      ownerAvatar: "林",
      calendarId: DEMO_SHARED_SPACE_ID,
      visibility: "shared",
      source: "synced",
      readOnly: true,
    },
  ]
  return raw.map((item) => normalizeEntry(item) as ScheduleEntry)
}
