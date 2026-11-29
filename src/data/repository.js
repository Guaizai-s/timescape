import {
  categories,
  defaultColorForEntry,
  defaultPrepDays,
  ENTRY_KINDS,
  entryInterval,
  exampleEntries,
  isDateKey,
  PASTEL_COLORS,
} from '../schedule.js';
import {
  isValidCheckIn,
  normalizeCheckIn,
  normalizeGoal,
  normalizeOwner,
  validateGoal,
} from './goals.js';

export const STORAGE_KEY = 'timescape.v1'; // Keep the origin's existing records and theme.
// v2: color / prepDays / subtasks. v3: three kinds + isMilestone, ownership fields, goals & check-ins.
export const SCHEMA_VERSION = 3;
export const VALID_KINDS = ENTRY_KINDS;
const ID_PATTERN = /^[\w-]{1,128}$/;

function normalizeSubtasks(subtasks) {
  if (!Array.isArray(subtasks)) return [];
  const seen = new Set();
  const result = [];
  for (let index = 0; index < subtasks.length && result.length < 50; index++) {
    const raw = subtasks[index];
    if (!raw || typeof raw !== 'object') continue;
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 120) : '';
    if (!text) continue;
    let id = typeof raw.id === 'string' && /^[\w-]{1,64}$/.test(raw.id) ? raw.id : `sub-${index + 1}`;
    while (seen.has(id)) id = `${id}_${index + 1}`;
    seen.add(id);
    result.push({ id, text, done: Boolean(raw.done) });
  }
  return result;
}

const pick = (...values) => values.find((value) => value !== undefined && value !== null);

/**
 * Migrates any historical shape to the unified model:
 * kind ∈ event | task | notice, milestones are events with isMilestone = true.
 * Also accepts the PRD aliases startDate / startTime / endTime on import.
 */
export function normalizeEntry(entry) {
  const rawKind = entry.kind ?? entry.type ?? 'event';
  const legacyMilestone = rawKind === 'milestone';
  const kind = legacyMilestone ? 'event' : rawKind;
  const title = typeof entry.title === 'string' ? entry.title.trim() : '';
  const date = pick(entry.date, entry.startDate) || '';
  const start = pick(entry.start, entry.startTime) || '';
  const end = pick(entry.end, entry.endTime) || '';
  const isMilestone = kind === 'event' && (legacyMilestone || entry.isMilestone === true);
  const allDay = typeof entry.allDay === 'boolean' ? entry.allDay : !start;
  // Preparation periods only apply to milestones; an explicit 0 is kept as 0.
  const rawPrep = !isMilestone
    ? 0
    : entry.prepDays === undefined || entry.prepDays === null || entry.prepDays === ''
      ? defaultPrepDays(title)
      : Number(entry.prepDays);
  const prepDays = Number.isFinite(rawPrep) ? Math.max(0, Math.min(730, Math.round(rawPrep))) : NaN;
  const color = PASTEL_COLORS.includes(entry.color)
    ? entry.color
    : defaultColorForEntry({ ...entry, title, kind, isMilestone });
  const { type: _type, startDate: _startDate, startTime: _startTime, endTime: _endTime, ...rest } = entry;
  return {
    ...rest,
    ...normalizeOwner(entry),
    kind,
    isMilestone,
    title,
    color,
    prepDays,
    subtasks: normalizeSubtasks(entry.subtasks),
    date,
    endDate: entry.endDate || date,
    allDay,
    start: allDay ? '' : start,
    end: allDay ? '' : end,
    done: kind !== 'notice' && Boolean(entry.done),
    linkId: kind === 'task' ? entry.linkId || '' : '',
    location: typeof entry.location === 'string' ? entry.location.trim().slice(0, 80) : '',
    note: typeof entry.note === 'string' ? entry.note.trim().slice(0, 500) : '',
  };
}

export function validateEntry(entry) {
  if (!entry.title || entry.title.length > 120) return '请输入 1–120 字的安排名称。';
  if (!VALID_KINDS.includes(entry.kind)) return '请选择有效的事项形式。';
  if (!categories.includes(entry.category)) return '请选择有效的主题标签。';
  if (entry.isMilestone && entry.kind !== 'event') return '只有日程可以标记为考试 / 比赛。';
  if (!PASTEL_COLORS.includes(entry.color)) return '请选择有效的卡片颜色。';
  if (!Number.isInteger(entry.prepDays) || entry.prepDays < 0 || entry.prepDays > 730) return '提前备考天数须在 0–730 天之间。';
  if (!isDateKey(entry.date) || !isDateKey(entry.endDate)) return '请选择有效的开始和结束日期。';
  if (entry.endDate < entry.date) return '结束日期不能早于开始日期。';
  const isTime = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!entry.allDay) {
    const startLabel = entry.kind === 'task' ? '截止时间' : '开始时间';
    if (!isTime(entry.start)) return `请填写${startLabel}，或选择全天。`;
    if (entry.end && !isTime(entry.end)) return '请填写有效的结束时间。';
    if (entry.endDate !== entry.date && !entry.end) return '跨天安排请填写结束时间，或选择全天。';
    if (entry.endDate === entry.date && entry.end && entry.end <= entry.start) return '结束时间须晚于开始时间；跨夜请调整结束日期。';
  }
  return '';
}

export function normalizePreferences(raw = {}) {
  return {
    showLunar: raw?.showLunar === true,
    calendarExpanded: raw?.calendarExpanded === true,
  };
}

export function normalizeSchedule(input) {
  if (!input || !Array.isArray(input.entries) || input.entries.length > 10000) throw new Error('日程文件格式不正确。');
  if (input.schemaVersion > SCHEMA_VERSION) throw new Error('这份日程由更新版本创建，请先更新应用。');
  const ids = new Set();
  const entries = input.entries.map((raw) => {
    if (!raw || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id) || ids.has(raw.id)) throw new Error('日程编号无效或重复。');
    const entry = normalizeEntry(raw);
    const error = validateEntry(entry);
    if (error) throw new Error(error);
    ids.add(entry.id);
    return entry;
  });
  // One event can carry many linked preparation tasks; only events are link targets.
  const linkTargets = new Set(entries.filter(({ kind }) => kind === 'event').map(({ id }) => id));
  for (const entry of entries) {
    if (entry.linkId && !linkTargets.has(entry.linkId)) entry.linkId = '';
  }

  const rawGoals = Array.isArray(input.goals) ? input.goals : [];
  if (rawGoals.length > 500) throw new Error('目标数量超出上限。');
  const goalIds = new Set();
  const goals = rawGoals.map((raw) => {
    if (!raw || typeof raw.id !== 'string' || !ID_PATTERN.test(raw.id) || goalIds.has(raw.id)) throw new Error('目标编号无效或重复。');
    const goal = normalizeGoal(raw);
    const error = validateGoal(goal);
    if (error) throw new Error(error);
    goalIds.add(goal.id);
    if (goal.linkedEntryId && !linkTargets.has(goal.linkedEntryId)) goal.linkedEntryId = '';
    return goal;
  });

  const rawCheckIns = Array.isArray(input.checkIns) ? input.checkIns : [];
  if (rawCheckIns.length > 50000) throw new Error('打卡记录数量超出上限。');
  const seenCheckIns = new Set();
  const checkIns = [];
  for (const raw of rawCheckIns) {
    if (!raw || typeof raw !== 'object') continue;
    const checkIn = normalizeCheckIn(raw);
    const key = `${checkIn.goalId}|${checkIn.date}`;
    if (!isValidCheckIn(checkIn, goalIds) || seenCheckIns.has(key) || seenCheckIns.has(checkIn.id)) continue;
    seenCheckIns.add(key);
    seenCheckIns.add(checkIn.id);
    checkIns.push(checkIn);
  }

  return {
    ...input,
    schemaVersion: SCHEMA_VERSION,
    entries,
    goals,
    checkIns,
    preferences: normalizePreferences(input.preferences),
    theme: ['system', 'light', 'dark'].includes(input.theme) ? input.theme : 'system',
  };
}

export function loadSchedule(today, storage = globalThis.localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  return normalizeSchedule(raw ? JSON.parse(raw) : { entries: exampleEntries(today), theme: 'system' });
}

export function saveSchedule(data, storage = globalThis.localStorage) {
  const normalized = normalizeSchedule({
    ...data,
    // Synced / foreign entries are never written into the personal local store.
    entries: data.entries.filter((entry) => (entry.source ?? 'local') === 'local'),
  });
  storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export async function updateSchedule(today, update, storage = globalThis.localStorage, locks = globalThis.navigator?.locks) {
  const apply = () => {
    const next = update(loadSchedule(today, storage));
    return next ? saveSchedule(next, storage) : null;
  };
  return locks ? locks.request(STORAGE_KEY, apply) : apply();
}

export function entriesOnDate(entries, date) {
  const day = entryInterval({ date, endDate: date, allDay: true });
  return entries.filter((entry) => {
    const span = entryInterval(entry);
    return span.start < day.end && span.end > day.start;
  });
}
