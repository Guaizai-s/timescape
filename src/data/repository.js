import {
  categories,
  defaultColorForEntry,
  defaultPrepDays,
  entryInterval,
  exampleEntries,
  isDateKey,
  PASTEL_COLORS,
} from '../schedule.js';

export const STORAGE_KEY = 'timescape.v1'; // Keep the origin's existing records and theme.
export const SCHEMA_VERSION = 2;
export const VALID_KINDS = ['event', 'task', 'notice', 'milestone'];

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

export function normalizeEntry(entry) {
  const kind = entry.kind ?? entry.type ?? 'event';
  const title = typeof entry.title === 'string' ? entry.title.trim() : '';
  const isMilestone = kind === 'milestone' || Boolean(entry.isMilestone);
  const allDay = kind === 'notice' || (typeof entry.allDay === 'boolean' ? entry.allDay : !entry.start);
  const rawPrep = entry.prepDays === undefined || entry.prepDays === null || entry.prepDays === ''
    ? (isMilestone ? defaultPrepDays(title) : 0)
    : Number(entry.prepDays);
  const prepDays = Number.isFinite(rawPrep) ? Math.max(0, Math.min(730, Math.round(rawPrep))) : NaN;
  const color = PASTEL_COLORS.includes(entry.color)
    ? entry.color
    : defaultColorForEntry({ ...entry, title, kind, isMilestone });
  return {
    ...entry,
    kind,
    isMilestone,
    title,
    color,
    prepDays,
    subtasks: normalizeSubtasks(entry.subtasks),
    endDate: entry.endDate || entry.date,
    allDay,
    start: allDay ? '' : entry.start || '',
    end: allDay ? '' : entry.end || '',
    done: kind !== 'notice' && Boolean(entry.done),
    linkId: kind === 'task' ? entry.linkId || '' : '',
  };
}

export function validateEntry(entry) {
  if (!entry.title || entry.title.length > 120) return '请输入 1–120 字的安排名称。';
  if (!VALID_KINDS.includes(entry.kind) || !categories.includes(entry.category)) return '请选择有效的类型和主题。';
  if (!PASTEL_COLORS.includes(entry.color)) return '请选择有效的卡片颜色。';
  if (!Number.isInteger(entry.prepDays) || entry.prepDays < 0 || entry.prepDays > 730) return '提前备考天数须在 0–730 天之间。';
  if (!isDateKey(entry.date) || !isDateKey(entry.endDate)) return '请选择有效的开始和结束日期。';
  if (entry.endDate < entry.date) return '结束日期不能早于开始日期。';
  const isTime = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!entry.allDay) {
    if (!isTime(entry.start)) return '请填写开始时间，或选择全天。';
    if (entry.end && !isTime(entry.end)) return '请填写有效的结束时间。';
    if (entry.endDate !== entry.date && !entry.end) return '跨天安排请填写结束时间，或选择全天。';
    if (entry.endDate === entry.date && entry.end && entry.end <= entry.start) return '结束时间须晚于开始时间；跨夜请调整结束日期。';
  }
  return '';
}

export function normalizeSchedule(input) {
  if (!input || !Array.isArray(input.entries) || input.entries.length > 10000) throw new Error('日程文件格式不正确。');
  if (input.schemaVersion > SCHEMA_VERSION) throw new Error('这份日程由更新版本创建，请先更新应用。');
  const ids = new Set();
  const entries = input.entries.map((raw) => {
    if (!raw || typeof raw.id !== 'string' || !/^[\w-]{1,128}$/.test(raw.id) || ids.has(raw.id)) throw new Error('日程编号无效或重复。');
    const entry = normalizeEntry(raw);
    const error = validateEntry(entry);
    if (error) throw new Error(error);
    ids.add(entry.id);
    return entry;
  });
  const linkTargets = new Set(entries.filter(({ kind, isMilestone }) => kind === 'event' || kind === 'milestone' || isMilestone).map(({ id }) => id));
  for (const entry of entries) {
    if (entry.linkId && !linkTargets.has(entry.linkId)) entry.linkId = '';
  }
  return {
    ...input,
    schemaVersion: SCHEMA_VERSION,
    entries,
    theme: ['system', 'light', 'dark'].includes(input.theme) ? input.theme : 'system',
  };
}

export function loadSchedule(today, storage = globalThis.localStorage) {
  const raw = storage.getItem(STORAGE_KEY);
  return normalizeSchedule(raw ? JSON.parse(raw) : { entries: exampleEntries(today), theme: 'system' });
}

export function saveSchedule(data, storage = globalThis.localStorage) {
  const normalized = normalizeSchedule(data);
  storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function entriesOnDate(entries, date) {
  const day = entryInterval({ date, endDate: date, allDay: true });
  return entries.filter((entry) => {
    const span = entryInterval(entry);
    return span.start < day.end && span.end > day.start;
  });
}
