import {
  addDays,
  categories,
  dateKey,
  dayNumber,
  isDateKey,
  PASTEL_COLORS,
  startOfWeek,
} from '../schedule.js';

export const GOAL_RULES = ['total_count', 'total_duration', 'weekly_freq'];
export const GOAL_ICONS = ['target', 'book', 'dumbbell', 'sunrise', 'pen', 'code', 'music', 'heart'];
export const GOAL_STATUSES = ['active', 'completed', 'archived'];

const ID_PATTERN = /^[\w-]{1,128}$/;
const cleanText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const clampInt = (value, min, max, fallback) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};

export function normalizeOwner(raw = {}) {
  const ownerId = cleanText(raw.ownerId, 64) || 'self';
  return {
    ownerId,
    ownerName: cleanText(raw.ownerName, 40),
    ownerAvatar: cleanText(raw.ownerAvatar, 300),
    calendarId: cleanText(raw.calendarId, 64) || 'personal',
    visibility: raw.visibility === 'shared' ? 'shared' : 'private',
    source: raw.source === 'synced' ? 'synced' : 'local',
    readOnly: typeof raw.readOnly === 'boolean' ? raw.readOnly : ownerId !== 'self',
  };
}

export function normalizeGoal(raw) {
  const ruleType = GOAL_RULES.includes(raw.ruleType) ? raw.ruleType : 'total_count';
  const startDate = isDateKey(raw.startDate) ? raw.startDate : dateKey();
  const status = GOAL_STATUSES.includes(raw.status) ? raw.status : 'active';
  return {
    ...normalizeOwner(raw),
    id: raw.id,
    title: cleanText(raw.title, 60),
    category: categories.includes(raw.category) ? raw.category : '备考',
    icon: GOAL_ICONS.includes(raw.icon) ? raw.icon : 'target',
    color: PASTEL_COLORS.includes(raw.color) ? raw.color : 'purple',
    ruleType,
    targetValue: clampInt(
      raw.targetValue,
      1,
      ruleType === 'total_duration' ? 100000 : 1000,
      ruleType === 'weekly_freq' ? 4 : ruleType === 'total_duration' ? 600 : 21,
    ),
    weeklyTarget: ruleType === 'weekly_freq' ? clampInt(raw.weeklyTarget, 1, 7, 3) : undefined,
    linkedEntryId: cleanText(raw.linkedEntryId, 128),
    startDate,
    deadlineDate: isDateKey(raw.deadlineDate) ? raw.deadlineDate : '',
    status,
    completedAt: status === 'completed' && typeof raw.completedAt === 'string' ? raw.completedAt : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    showOnCalendar: raw.showOnCalendar !== false,
  };
}

export function validateGoal(goal) {
  if (!goal.title) return '请输入 1–60 字的目标名称。';
  if (!GOAL_RULES.includes(goal.ruleType)) return '请选择有效的达标规则。';
  if (goal.deadlineDate && goal.deadlineDate < goal.startDate) return '截止日期不能早于开始日期。';
  return '';
}

export function formatDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  if (total < 60) return `${total} 分钟`;
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  return mins ? `${hours} 小时 ${mins} 分` : `${hours} 小时`;
}

export function normalizeCheckIn(raw) {
  const value = raw.value === undefined || raw.value === null || raw.value === '' ? undefined : Number(raw.value);
  return {
    id: raw.id,
    goalId: raw.goalId,
    date: raw.date,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    note: cleanText(raw.note, 120),
    ...(Number.isFinite(value) ? { value: Math.max(0, Math.min(100000, value)) } : {}),
  };
}

export function isValidCheckIn(checkIn, goalIds) {
  return ID_PATTERN.test(checkIn.id || '') && goalIds.has(checkIn.goalId) && isDateKey(checkIn.date);
}

/** Check-ins of the goal's current period, one per day, oldest first. */
export function goalCheckIns(goal, checkIns) {
  const byDate = new Map();
  for (const item of checkIns) {
    if (item.goalId !== goal.id || item.date < goal.startDate) continue;
    if (goal.deadlineDate && item.date > goal.deadlineDate) continue;
    if (!byDate.has(item.date)) byDate.set(item.date, item);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function streaks(dates, today) {
  const days = dates.map(dayNumber);
  let longest = 0;
  let run = 0;
  for (let index = 0; index < days.length; index++) {
    run = index && days[index] === days[index - 1] + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  // The current streak survives until the end of today even if today is not checked yet.
  const set = new Set(days);
  let cursor = dayNumber(today);
  if (!set.has(cursor)) cursor -= 1;
  let current = 0;
  while (set.has(cursor)) {
    current += 1;
    cursor -= 1;
  }
  return { longest, current };
}

export function weeklyCounts(dates) {
  const counts = new Map();
  for (const date of dates) {
    const week = startOfWeek(date);
    counts.set(week, (counts.get(week) || 0) + 1);
  }
  return counts;
}

export function computeGoalStats(goal, checkIns, today = dateKey()) {
  const items = goalCheckIns(goal, checkIns);
  const dates = items.map((item) => item.date);
  const { longest, current } = streaks(dates, today);
  const weeks = weeklyCounts(dates);
  const weeklyTarget = goal.weeklyTarget || 1;
  const weeksMet = [...weeks.values()].filter((count) => count >= weeklyTarget).length;
  const valueSum = items.reduce((sum, item) => sum + (item.value || 0), 0);
  const achievedValue = goal.ruleType === 'total_count'
    ? dates.length
    : goal.ruleType === 'total_duration'
      ? valueSum
      : weeksMet;
  const progress = Math.min(1, achievedValue / goal.targetValue);
  const unit = goal.ruleType === 'weekly_freq' ? '周' : goal.ruleType === 'total_duration' ? '分钟' : '次';
  return {
    total: dates.length,
    currentStreak: current,
    longestStreak: longest,
    weeksMet,
    thisWeekCount: weeks.get(startOfWeek(today)) || 0,
    achievedValue,
    unit,
    progress,
    percent: Math.round(progress * 100),
    achieved: achievedValue >= goal.targetValue,
    checkedToday: dates.includes(today),
    expired: Boolean(goal.deadlineDate && goal.deadlineDate < today && achievedValue < goal.targetValue),
    valueSum,
    dates,
  };
}

export function ruleLabel(goal) {
  if (goal.ruleType === 'total_duration') return `累计时长 ${formatDuration(goal.targetValue)}`;
  if (goal.ruleType === 'weekly_freq') return `每周 ${goal.weeklyTarget || 1} 次，坚持 ${goal.targetValue} 周`;
  return `累计打卡 ${goal.targetValue} 次`;
}

export function reconcileGoalCompletion(goal, checkIns, today = dateKey(), now = new Date().toISOString()) {
  if (goal.status === 'archived') return goal;
  const achieved = computeGoalStats(goal, checkIns, today).achieved;
  if (goal.status === 'active' && achieved) return { ...goal, status: 'completed', completedAt: now };
  if (goal.status === 'completed' && !achieved) return { ...goal, status: 'active', completedAt: '' };
  return goal;
}

/** Flip active goals that meet their rule to completed. Returns ids that changed. */
export function applyGoalAutoCompletion(goals, checkIns, today = dateKey(), now = new Date().toISOString()) {
  const completed = [];
  const next = goals.map((goal) => {
    if (goal.status !== 'active') return goal;
    const updated = reconcileGoalCompletion(goal, checkIns, today, now);
    if (updated.status === 'completed') completed.push(goal.id);
    return updated;
  });
  return { goals: next, completed };
}

/** Is the goal running on that date (used by the calendar's daily list)? */
export function goalActiveOn(goal, date) {
  if (goal.status === 'archived') return false;
  if (date < goal.startDate) return false;
  if (goal.deadlineDate && date > goal.deadlineDate) return false;
  if (goal.status === 'completed' && goal.completedAt && date > dateKey(new Date(goal.completedAt))) return false;
  return true;
}

export function recentDays(today, count) {
  return Array.from({ length: count }, (_, index) => addDays(today, index - count + 1));
}
