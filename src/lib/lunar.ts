const SOLAR_HOLIDAYS: Record<string, string> = {
  "01-01": "元旦",
  "02-14": "情人节",
  "03-08": "妇女节",
  "04-05": "清明",
  "05-01": "劳动节",
  "05-04": "青年节",
  "06-01": "儿童节",
  "09-10": "教师节",
  "10-01": "国庆节",
  "12-25": "圣诞节",
}

const LUNAR_DAYS = [
  "",
  "初一",
  "初二",
  "初三",
  "初四",
  "初五",
  "初六",
  "初七",
  "初八",
  "初九",
  "初十",
  "十一",
  "十二",
  "十三",
  "十四",
  "十五",
  "十六",
  "十七",
  "十八",
  "十九",
  "二十",
  "廿一",
  "廿二",
  "廿三",
  "廿四",
  "廿五",
  "廿六",
  "廿七",
  "廿八",
  "廿九",
  "三十",
]

let chineseFormatter: Intl.DateTimeFormat | null = null
try {
  chineseFormatter = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
    month: "short",
    day: "numeric",
  })
} catch {
  chineseFormatter = null
}

const cache = new Map<string, string>()

export function getLunarOrHolidayLabel(dateKey: string): string {
  const cached = cache.get(dateKey)
  if (cached !== undefined) return cached

  const md = dateKey.slice(5, 10)
  if (SOLAR_HOLIDAYS[md]) {
    cache.set(dateKey, SOLAR_HOLIDAYS[md])
    return SOLAR_HOLIDAYS[md]
  }

  if (!chineseFormatter) {
    cache.set(dateKey, "")
    return ""
  }

  try {
    const [y, m, d] = dateKey.split("-").map(Number)
    const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0))
    const parts = chineseFormatter.formatToParts(dt)
    const monthPart = parts.find((p) => p.type === "month")?.value || ""
    const dayNum = Number(parts.find((p) => p.type === "day")?.value)
    const label = dayNum === 1 ? monthPart : LUNAR_DAYS[dayNum] || ""
    cache.set(dateKey, label)
    return label
  } catch {
    cache.set(dateKey, "")
    return ""
  }
}
