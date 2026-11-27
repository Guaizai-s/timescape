export const categories = ['备考', '课程', '校园', '生活'];
export const PASTEL_COLORS = ['purple', 'blue', 'pink', 'yellow', 'green', 'orange', 'cyan', 'indigo', 'white'];
export const CATEGORY_COLORS = {
  '备考': 'purple',
  '课程': 'blue',
  '校园': 'orange',
  '生活': 'green',
};
export const weekdays = '日一二三四五六';
export const DAY_MS = 86_400_000;
const pad = (number) => String(number).padStart(2, '0');

export function dateKey(date = new Date()) {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function civilDate(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  const result = new Date(0);
  result.setUTCHours(0, 0, 0, 0);
  result.setUTCFullYear(year, month - 1, day);
  return result;
}

export function isDateKey(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key) || key < '0001-01-01') return false;
  const value = civilDate(key);
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === key;
}

export const dayNumber = (key) => civilDate(key).getTime() / DAY_MS;
export const dateFromDay = (day) => new Date(Math.floor(day) * DAY_MS).toISOString().slice(0, 10);
export const addDays = (key, amount) => dateFromDay(dayNumber(key) + amount);
export const startOfWeek = (key) => addDays(key, -((civilDate(key).getUTCDay() + 6) % 7));

export function displayDate(key, withWeekday = false, referenceYear = '') {
  const value = civilDate(key);
  const year = String(value.getUTCFullYear()).padStart(4, '0');
  const prefix = referenceYear && referenceYear !== year ? `${year}年` : '';
  const label = `${prefix}${value.getUTCMonth() + 1}月${value.getUTCDate()}日`;
  return withWeekday ? `${label} 星期${weekdays[value.getUTCDay()]}` : label;
}

export function shortDateLabel(key, referenceYear = '') {
  const [year, month, day] = String(key).split('-');
  const m = Number(month);
  const d = Number(day);
  if (referenceYear && year !== referenceYear) return `${year.slice(2)}/${m}/${d}`;
  return `${m}/${d}`;
}

export const ENTRY_KINDS = ['event', 'task', 'notice'];

// Milestones are events flagged with isMilestone; the legacy kind 'milestone' is migrated on load.
export function isMilestoneEntry(entry) {
  return Boolean(entry && entry.kind === 'event' && entry.isMilestone === true);
}

export function defaultPrepDays(title = '') {
  if (/(考研|国赛|全国|雅思|托福|公考|法考)/i.test(title)) return 60;
  if (/(省赛|比赛|竞赛|六级|四级|cet-?[46]|教资|蓝桥|建模)/i.test(title)) return 45;
  return 30;
}

export function defaultColorForEntry(entry = {}) {
  if (PASTEL_COLORS.includes(entry.color)) return entry.color;
  if (isMilestoneEntry(entry)) {
    if (/(考研|决赛|国赛)/.test(entry.title || '')) return 'pink';
    if (/(蓝桥|建模|编程|算法)/.test(entry.title || '')) return 'indigo';
    if (/(四级|六级|英语|雅思|托福)/i.test(entry.title || '')) return 'purple';
  }
  return CATEGORY_COLORS[entry.category] || 'blue';
}

export function countdownInfo(targetDate, todayKey = dateKey()) {
  if (!isDateKey(targetDate) || !isDateKey(todayKey)) {
    return { days: 0, label: '', shortLabel: '', state: 'upcoming' };
  }
  const days = Math.round(dayNumber(targetDate) - dayNumber(todayKey));
  if (days === 0) return { days: 0, label: '今天', shortLabel: '今天', state: 'today' };
  if (days > 0) return { days, label: `还有 ${days} 天`, shortLabel: `${days}天`, state: 'upcoming' };
  const passed = Math.abs(days);
  return { days, label: `已过 ${passed} 天`, shortLabel: `已过${passed}天`, state: 'past' };
}

const minuteOf = (time) => {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
};

// Civil dates stay independent of DST. Timed ends are exclusive; all-day ends
// are inclusive in the editor and converted to an exclusive interval here.
export function entryInterval(entry) {
  const first = dayNumber(entry.date);
  const last = dayNumber(entry.endDate || entry.date);
  if (entry.allDay || !entry.start) return { start: first, end: last + 1 };
  const start = first + minuteOf(entry.start) / 1440;
  const end = entry.end ? last + minuteOf(entry.end) / 1440 : start + 1 / 1440;
  return { start, end };
}

// Timeline rendering interval: untimed points get a minimum visible duration so theyr
// never collapse to a 1-minute sliver. Day membership still uses entryInterval.
export const MIN_DISPLAY_MINUTES = 30;
export function displayInterval(entry, minMinutes = MIN_DISPLAY_MINUTES) {
  const span = entryInterval(entry);
  const minimum = minMinutes / 1440;
  return span.end - span.start < minimum ? { start: span.start, end: span.start + minimum } : span;
}

export function daySegment(entry, day) {
  const allDay = entry.allDay || !entry.start;
  return {
    allDay,
    start: allDay ? '' : entry.date < day ? '00:00' : entry.start,
    end: allDay ? '' : (entry.endDate || entry.date) > day ? '24:00' : entry.end,
    continuesBefore: entry.date < day,
    continuesAfter: (entry.endDate || entry.date) > day,
  };
}

export function timeLabel(entry) {
  const endDate = entry.endDate || entry.date;
  const allDay = entry.allDay || !entry.start;
  if (endDate !== entry.date) {
    return allDay
      ? `${displayDate(entry.date)}–${displayDate(endDate)}，全天`
      : `${displayDate(entry.date)} ${entry.start}–${displayDate(endDate)} ${entry.end}`;
  }
  if (allDay) return '全天';
  return entry.end ? `${entry.start}–${entry.end}` : entry.start;
}

const numeral = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function chineseNumber(value) {
  if (/^\d+$/.test(value)) return Number(value);
  if (value.includes('十')) {
    const [tens, ones] = value.split('十');
    return (tens ? numeral[tens] : 1) * 10 + (ones ? numeral[ones] : 0);
  }
  return Number([...value].map((digit) => numeral[digit]).join(''));
}

const clock = /^(?:(凌晨|早上|上午|中午|下午|傍晚|晚上|夜里)\s*)?(\d{1,2}|[零〇一二两三四五六七八九十]{1,3})(?::(\d{2})|点(?:(半|一刻|三刻)|(\d{1,2}|[零〇一二两三四五六七八九十]{1,3})分|(\d{2}|[一二三四五]?十[一二三四五六七八九]?|[零〇][一二三四五六七八九]))?)/;
const afternoon = new Set(['下午', '傍晚', '晚上', '夜里']);
function readClock(text, inheritedPeriod = '') {
  const match = clock.exec(text);
  if (!match) return null;
  const [, explicitPeriod, rawHour, numericMinute, quarter, markedMinute, bareMinute] = match;
  const period = explicitPeriod || inheritedPeriod;
  const originalHour = chineseNumber(rawHour);
  let hour = originalHour;
  const minute = quarter ? ({ 半: 30, 一刻: 15, 三刻: 45 })[quarter] : chineseNumber(numericMinute || markedMinute || bareMinute || '0');
  if ((afternoon.has(period) && hour < 12) || (period === '中午' && hour >= 1 && hour <= 3)) hour += 12;
  if (period === '凌晨' && hour === 12) hour = 0;
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) return null;
  return { hour, minute, originalHour, period, explicitPeriod, length: match[0].length };
}
const clockLabel = ({ hour, minute }) => `${pad(hour)}:${pad(minute)}`;

const YEAR_OFFSETS = { 去年: -1, 今年: 0, 本年: 0, 明年: 1, 次年: 1, 后年: 2, 大后年: 3 };

function readDate(text, baseDate) {
  const relative = /^(今天|明天|后天|大后天|昨天|今晚|明晚|今早|明早)/.exec(text);
  const week = /^(下周|本周|这周|周|下星期|星期)([一二三四五六日天])/.exec(text);
  const yearRelativeCalendar = /^(去年|今年|本年|明年|次年|后年|大后年)\s*(\d{1,2}|[一二三四五六七八九十]{1,3})月(\d{1,2}|[一二三四五六七八九十]{1,3})[日号]?/.exec(text);
  const calendar = /^(?:(\d{4})\s*年\s*)?(\d{1,2}|[一二三四五六七八九十]{1,3})月(\d{1,2}|[一二三四五六七八九十]{1,3})[日号]/.exec(text);
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?!\d)/.exec(text);
  const matched = relative || week || yearRelativeCalendar || calendar || iso;
  if (!matched) return null;
  let date = baseDate;
  let period = '';
  let implicitYear = false;
  if (relative) {
    const offsets = { 今天: 0, 明天: 1, 后天: 2, 大后天: 3, 昨天: -1, 今晚: 0, 明晚: 1, 今早: 0, 明早: 1 };
    date = addDays(baseDate, offsets[relative[1]]);
    period = relative[1].endsWith('晚') ? '晚上' : relative[1].endsWith('早') ? '早上' : '';
  } else if (week) {
    const day = week[2] === '天' ? 6 : (weekdays.indexOf(week[2]) + 6) % 7;
    date = addDays(startOfWeek(baseDate), day + (week[1].startsWith('下') ? 7 : 0));
    if (['周', '星期'].includes(week[1]) && date < baseDate) date = addDays(date, 7);
  } else if (yearRelativeCalendar) {
    const year = String(Number(baseDate.slice(0, 4)) + YEAR_OFFSETS[yearRelativeCalendar[1]]).padStart(4, '0');
    const month = chineseNumber(yearRelativeCalendar[2]);
    const day = chineseNumber(yearRelativeCalendar[3]);
    date = `${year}-${pad(month)}-${pad(day)}`;
  } else if (calendar) {
    const year = calendar[1] || baseDate.slice(0, 4);
    const month = chineseNumber(calendar[2]);
    const day = chineseNumber(calendar[3]);
    date = `${year}-${pad(month)}-${pad(day)}`;
    implicitYear = !calendar[1];
  } else {
    const [, year, month, day] = iso;
    date = `${year}-${pad(Number(month))}-${pad(Number(day))}`;
  }
  return { date: isDateKey(date) ? date : '', length: matched[0].length, period, implicitYear };
}

const MILESTONE_PATTERN = /(比赛|竞赛|考试|考研|六级|四级|省赛|国赛|答辩|初赛|复赛|决赛|期末|大考|雅思|托福|教资|公考|法考|挑战杯|互联网\+|蓝桥杯|建模|\bddl\b|ddl|cet-?[46])/i;

function inferCategory(title, isMilestone) {
  if (isMilestone) {
    if (/(答辩|期末|论文|课程设计)/.test(title)) return '课程';
    return '备考';
  }
  if (/(背单词|自习|复习|刷题|真题|模考|备考|图书馆)/.test(title)) return '备考';
  if (/(上课|课程|实验|讲座|作业|论文|小组讨论|课堂|笔记|早八|研讨)/.test(title)) return '课程';
  if (/(校运会|社团|校园|志愿|班会|迎新|球赛|演出|活动)/.test(title)) return '校园';
  return '生活';
}

export function parseQuickEntry(input, baseDate = dateKey(), selectedDate = baseDate) {
  let text = input.normalize('NFKC').trim();
  const prefixMatch = /^(?:(仅知晓|知晓|待办|里程碑)[：:\s]*|(备忘|日程)[：:\s]+)/.exec(text);
  const kindWord = prefixMatch ? prefixMatch[1] || prefixMatch[2] : '';
  if (prefixMatch) text = text.slice(prefixMatch[0].length);
  const datePrefix = readDate(text, baseDate);
  let date = datePrefix ? datePrefix.date : selectedDate;
  let warning = date ? '' : '这一天不存在，请重新选择日期。';
  if (datePrefix) text = text.slice(datePrefix.length).trimStart();
  const explicitAllDay = /^全天\s*/.exec(text);
  if (explicitAllDay) text = text.slice(explicitAllDay[0].length);
  const first = explicitAllDay ? null : readClock(text, datePrefix?.period);
  if (first) text = text.slice(first.length).trimStart();
  let endDate = date;
  let end = '';
  let hasDateRange = false;
  const separator = /^(?:到|至|[-~—–])\s*/.exec(text);
  if (separator) {
    let tail = text.slice(separator[0].length);
    const relativeEnd = /^(?:今天|明天|后天|大后天|昨天|今晚|明晚|今早|明早|下周|本周|这周|周|下星期|星期|去年|今年|本年|明年|次年|后年|大后年)/.test(tail);
    const secondDate = readDate(tail, relativeEnd ? baseDate : date || baseDate);
    if (secondDate) {
      hasDateRange = true;
      endDate = secondDate.date;
      tail = tail.slice(secondDate.length).trimStart();
      if (secondDate.implicitYear && endDate && date && endDate < date) {
        const nextYear = `${Number(date.slice(0, 4)) + 1}${endDate.slice(4)}`;
        endDate = isDateKey(nextYear) ? nextYear : '';
      }
    }
    const second = first ? readClock(tail, secondDate ? secondDate.period : first.period) : null;
    if (second) {
      if (!secondDate && !second.explicitPeriod && second.originalHour < 12 && second.hour < first.hour && second.hour + 12 > first.hour && second.hour < 12) second.hour += 12;
      end = clockLabel(second);
      if (!secondDate && end <= clockLabel(first) && date) endDate = addDays(date, 1);
      text = tail.slice(second.length).trimStart();
    } else if (secondDate) {
      text = tail;
      if (first) warning ||= '已识别跨天日期，请补充结束时间。';
    }
    if (secondDate && !endDate) warning ||= '结束日期不存在，请重新选择。';
  }
  if (!first && !explicitAllDay && /^(?:凌晨|早上|上午|中午|下午|傍晚|晚上|夜里|\d{1,2}(?:点|:))/.test(text)) {
    warning ||= '没识别出具体时间，可以在下方补填。';
  }
  if (date && endDate && endDate < date) warning ||= '结束日期早于开始日期，请检查。';
  const cleanTitle = text.replace(/^[,，:：、\s]+/, '');
  const isMilestone = kindWord === '里程碑' || (!kindWord && MILESTONE_PATTERN.test(cleanTitle));
  const kind = kindWord
    ? (kindWord === '待办' ? 'task' : kindWord === '里程碑' || kindWord === '日程' ? 'event' : 'notice')
    : isMilestone || first || hasDateRange || explicitAllDay
      ? 'event'
      : 'task';
  // "仅知晓" keeps an optional time point; only entries without a clock time are all-day.
  const allDay = !first;
  const category = inferCategory(cleanTitle, isMilestone);
  const prepDays = isMilestone ? defaultPrepDays(cleanTitle) : 0;
  const color = defaultColorForEntry({ title: cleanTitle, kind, isMilestone, category });
  return {
    title: cleanTitle,
    date,
    endDate,
    kind,
    isMilestone,
    category,
    color,
    prepDays,
    allDay,
    start: allDay ? '' : clockLabel(first),
    end: allDay ? '' : end,
    warning,
  };
}

export function exampleEntries(today) {
  const base = { demo: true, done: false, start: '', end: '', linkId: '', prepDays: 0, subtasks: [] };
  const currentYear = Number(today.slice(0, 4));
  const nextYear = currentYear + 1;
  const pickFuture = (candidate, fallbackOffset) => (isDateKey(candidate) && candidate > addDays(today, 14) ? candidate : addDays(today, fallbackOffset));
  const lanqiaoDate = pickFuture(`${nextYear}-04-12`, 140);
  const cet6Date = pickFuture(`${nextYear}-06-14`, 200);
  const mcmDate = pickFuture(`${nextYear}-09-10`, 285);
  const kaoyanDate = pickFuture(`${nextYear}-12-20`, 380);
  return [
    { ...base, id: 'demo-library', title: '图书馆自习', date: today, kind: 'event', category: '备考', color: 'purple', start: '09:00', end: '10:30', location: '图书馆三楼' },
    { ...base, id: 'demo-class', title: '高等数学研讨课', date: today, kind: 'event', category: '课程', color: 'blue', start: '15:10', end: '16:40', location: '教学楼 A302' },
    { ...base, id: 'demo-group', title: '小组课题讨论', date: today, kind: 'event', category: '课程', color: 'cyan', start: '15:30', end: '16:00' },
    { ...base, id: 'demo-words', title: '背高频核心词 80 个', date: today, kind: 'task', category: '备考', color: 'yellow', linkId: 'demo-exam' },
    { ...base, id: 'demo-notes', title: '整理课堂笔记与错题', date: today, kind: 'task', category: '课程', color: 'green' },
    { ...base, id: 'demo-games', title: '校园文化艺术节', date: today, endDate: addDays(today, 2), allDay: true, kind: 'notice', category: '校园', color: 'orange' },
    {
      ...base,
      id: 'demo-exam',
      title: '四级模考冲刺',
      date: addDays(today, 12),
      kind: 'event',
      isMilestone: true,
      category: '备考',
      color: 'purple',
      prepDays: 21,
      start: '09:00',
      end: '11:20',
      subtasks: [
        { id: 'cet4-1', text: '完成近 3 年听力真题精听', done: true },
        { id: 'cet4-2', text: '限时演练作文与段落翻译', done: false },
      ],
    },
    {
      ...base,
      id: 'demo-final',
      title: '期末考试周',
      date: addDays(today, 48),
      endDate: addDays(today, 52),
      allDay: true,
      kind: 'event',
      isMilestone: true,
      category: '课程',
      color: 'blue',
      prepDays: 30,
      subtasks: [
        { id: 'fin-1', text: '梳理高数与线代核心题型', done: true },
        { id: 'fin-2', text: '完成专业课往年卷自测', done: false },
      ],
    },
    {
      ...base,
      id: 'demo-lanqiao',
      title: '蓝桥杯省赛',
      date: lanqiaoDate,
      allDay: true,
      kind: 'event',
      isMilestone: true,
      category: '备考',
      color: 'indigo',
      prepDays: 45,
      subtasks: [
        { id: 'lq-1', text: '动态规划与图论专题训练', done: false },
        { id: 'lq-2', text: '省赛模拟赛 3 场', done: false },
      ],
    },
    {
      ...base,
      id: 'demo-cet6',
      title: '大学英语六级考试',
      date: cet6Date,
      kind: 'event',
      isMilestone: true,
      category: '备考',
      color: 'pink',
      prepDays: 45,
      start: '15:00',
      end: '17:25',
      subtasks: [
        { id: 'cet6-1', text: '刷完 10 套六级阅读真题', done: false },
        { id: 'cet6-2', text: '整理高频学术写作模板', done: false },
      ],
    },
    {
      ...base,
      id: 'demo-mcm',
      title: '全国大学生数学建模国赛',
      date: mcmDate,
      endDate: addDays(mcmDate, 2),
      allDay: true,
      kind: 'event',
      isMilestone: true,
      category: '备考',
      color: 'cyan',
      prepDays: 60,
      subtasks: [
        { id: 'mcm-1', text: '组队分工（建模/编程/论文）', done: true },
        { id: 'mcm-2', text: '暑期美赛与国赛真题集训', done: false },
      ],
    },
    {
      ...base,
      id: 'demo-kaoyan',
      title: '年度大考 / 考研初试',
      date: kaoyanDate,
      endDate: addDays(kaoyanDate, 1),
      allDay: true,
      kind: 'event',
      isMilestone: true,
      category: '备考',
      color: 'orange',
      prepDays: 90,
      subtasks: [
        { id: 'ky-1', text: '一轮基础知识点全覆盖', done: false },
        { id: 'ky-2', text: '二轮真题套卷与政治背诵', done: false },
      ],
    },
  ];
}
