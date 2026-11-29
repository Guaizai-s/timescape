import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  countdownInfo,
  daySegment,
  displayInterval,
  isDateKey,
  isMilestoneEntry,
  MIN_DISPLAY_MINUTES,
  PASTEL_COLORS,
  parseQuickEntry,
} from '../src/schedule.js';
import {
  entriesOnDate,
  loadSchedule,
  normalizeEntry,
  normalizeSchedule,
  saveSchedule,
  SCHEMA_VERSION,
  STORAGE_KEY,
  updateSchedule,
  validateEntry,
} from '../src/data/repository.js';

const today = '2026-11-09';
const entry = (changes = {}) => normalizeEntry({
  id: 'event-1',
  title: '安排',
  kind: 'event',
  category: '生活',
  date: today,
  start: '15:00',
  end: '16:00',
  ...changes,
});

for (const [text, expected] of [
  ['下午3点上课', { title: '上课', start: '15:00', end: '', date: today, endDate: today, kind: 'event', allDay: false }],
  ['下午三点十分到四点四十上课', { title: '上课', start: '15:10', end: '16:40', date: today, endDate: today }],
  ['明天下午三点半到五点开会', { title: '开会', date: '2026-11-10', endDate: '2026-11-10', start: '15:30', end: '17:00' }],
  ['今天晚上十一点到明天凌晨一点值班', { title: '值班', date: today, endDate: '2026-11-10', start: '23:00', end: '01:00' }],
  ['23:00到01:00值班', { title: '值班', date: today, endDate: '2026-11-10', start: '23:00', end: '01:00' }],
  ['明天到后天校运会', { title: '校运会', date: '2026-11-10', endDate: '2026-11-11', allDay: true }],
  ['12月31日到1月2日旅行', { title: '旅行', date: '2026-12-31', endDate: '2027-01-02', allDay: true }],
  ['下周三上午九点考试', { title: '考试', date: '2026-11-18', start: '09:00', kind: 'event', isMilestone: true }],
  ['2026-11-12全天会议', { title: '会议', date: '2026-11-12', allDay: true, kind: 'event' }],
  ['仅知晓 明天到后天校运会', { title: '校运会', date: '2026-11-10', endDate: '2026-11-11', kind: 'notice', allDay: true }],
  ['仅知晓 明天上午九点查分', { title: '查分', date: '2026-11-10', kind: 'notice', allDay: false, start: '09:00' }],
  ['待办 下午三点背单词', { title: '背单词', kind: 'task', start: '15:00', allDay: false }],
  ['背单词', { title: '背单词', kind: 'task', allDay: true, start: '' }],
  ['明年6月14日 六级考试', { title: '六级考试', date: '2027-06-14', endDate: '2027-06-14', kind: 'event', isMilestone: true, prepDays: 45, category: '备考', allDay: true }],
  ['明年六月十四号下午三点 六级考试', { title: '六级考试', date: '2027-06-14', start: '15:00', kind: 'event', isMilestone: true, allDay: false }],
  ['2027年9月10日 数学建模国赛', { title: '数学建模国赛', date: '2027-09-10', kind: 'event', isMilestone: true, prepDays: 60, category: '备考' }],
  ['2027年12月20日 考研初试', { title: '考研初试', date: '2027-12-20', kind: 'event', isMilestone: true, prepDays: 60 }],
  ['后天 DDL 提交开题答辩材料', { title: 'DDL 提交开题答辩材料', date: '2026-11-11', kind: 'event', isMilestone: true, prepDays: 30 }],
  ['待办 报名六级考试', { title: '报名六级考试', kind: 'task', isMilestone: false, prepDays: 0 }],
]) {
  test(`识别：${text}`, () => {
    const draft = parseQuickEntry(text, today);
    for (const [key, value] of Object.entries(expected)) assert.equal(draft[key], value, key);
    assert.equal(draft.warning, '');
  });
}

test('无效日期和时间不会被悄悄当成有效时间', () => {
  assert.equal(isDateKey('2026-02-29'), false);
  assert.equal(isDateKey('2028-02-29'), true);
  assert.equal(isDateKey('0000-01-01'), false);
  assert.equal(isDateKey('0001-01-01'), true);
  assert.equal(isDateKey('9999-12-31'), true);
  assert.equal(parseQuickEntry('2月30日上课', today).date, '');
  assert.equal(parseQuickEntry('明年2月29日考试', today).date, '');
  assert.ok(parseQuickEntry('25:00上课', today).warning);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('未写日期使用所选日，今天和明天仍以实际今天为准', () => {
  assert.equal(parseQuickEntry('下午3点上课', today, '2026-12-01').date, '2026-12-01');
  assert.equal(parseQuickEntry('明天下午3点上课', today, '2026-12-01').date, '2026-11-10');
});

test('跨天日程每天可见，00:00 结束不占用下一天；无结束时刻条目在时间轴有最小显示宽度', () => {
  const span = entry({ date: '2026-11-09', endDate: '2026-11-12', start: '23:00', end: '01:00' });
  for (const day of ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12']) assert.equal(entriesOnDate([span], day).length, 1);
  for (const day of ['2026-11-08', '2026-11-13']) assert.equal(entriesOnDate([span], day).length, 0);
  assert.deepEqual(daySegment(span, '2026-11-10'), { allDay: false, start: '00:00', end: '24:00', continuesBefore: true, continuesAfter: true });
  const midnight = entry({ endDate: '2026-11-10', start: '23:00', end: '00:00' });
  assert.equal(entriesOnDate([midnight], '2026-11-10').length, 0);
  assert.equal(entriesOnDate([midnight], today).length, 1);

  const point = entry({ start: '09:00', end: '' });
  const spanDisplay = displayInterval(point);
  assert.ok(Math.abs((spanDisplay.end - spanDisplay.start) * 1440 - MIN_DISPLAY_MINUTES) < 0.001);
});

test('全天结束日期包含在范围内；无结束时间仅落在开始日；仅知晓可保留具体时间点', () => {
  const span = entry({ allDay: true, endDate: '2026-11-11' });
  assert.equal(entriesOnDate([span], '2026-11-11').length, 1);
  assert.equal(entriesOnDate([span], '2026-11-12').length, 0);
  const point = entry({ start: '23:59', end: '' });
  assert.equal(entriesOnDate([point], today).length, 1);
  assert.equal(entriesOnDate([point], '2026-11-10').length, 0);

  const timedNotice = normalizeEntry({
    id: 'n-1',
    title: '成绩公布',
    kind: 'notice',
    category: '备考',
    date: today,
    allDay: false,
    start: '10:00',
    end: '',
  });
  assert.equal(timedNotice.allDay, false);
  assert.equal(timedNotice.start, '10:00');
  assert.equal(validateEntry(timedNotice), '');
});

test('跨天时间和日期校验及新增字段校验', () => {
  assert.ok(validateEntry(entry({ endDate: '2026-11-08' })));
  assert.ok(validateEntry(entry({ end: '14:00' })));
  assert.ok(validateEntry(entry({ endDate: '2026-11-10', end: '' })));
  assert.ok(validateEntry(entry({ start: '24:00' })));
  assert.ok(validateEntry({ ...entry(), color: 'neon' }));
  assert.ok(validateEntry({ ...entry(), prepDays: -5 }));
  assert.equal(validateEntry(entry({ endDate: '2026-11-10', start: '23:00', end: '01:00' })), '');
  assert.equal(validateEntry(entry({ allDay: true, start: '', end: '' })), '');
});

test('里程碑统一归入 event + isMilestone，显式 prepDays=0 不回退，并保留归属元数据', () => {
  assert.equal(PASTEL_COLORS.length, 9);
  const ms = normalizeEntry({
    id: 'cet6',
    title: '大学英语六级考试',
    type: 'milestone',
    category: '备考',
    date: '2027-06-14',
    subtasks: [
      { id: 's1', text: ' 刷完真题 ', done: 1 },
      { id: 's1', text: '背高频词', done: 0 },
      { text: '   ' },
    ],
  });
  assert.equal(ms.kind, 'event');
  assert.equal(ms.isMilestone, true);
  assert.equal(isMilestoneEntry(ms), true);
  assert.equal(ms.prepDays, 45);
  assert.equal(ms.ownerId, 'self');
  assert.equal(ms.source, 'local');
  assert.equal(ms.readOnly, false);
  assert.ok(PASTEL_COLORS.includes(ms.color));
  assert.equal(ms.subtasks.length, 2);
  assert.equal(ms.subtasks[0].text, '刷完真题');
  assert.equal(ms.subtasks[0].done, true);
  assert.notEqual(ms.subtasks[0].id, ms.subtasks[1].id);

  const zeroPrep = normalizeEntry({
    id: 'ms-zero',
    title: '裸考模拟',
    kind: 'event',
    isMilestone: true,
    category: '备考',
    date: '2027-06-14',
    prepDays: 0,
  });
  assert.equal(zeroPrep.prepDays, 0);

  const cd = countdownInfo('2026-11-19', today);
  assert.equal(cd.days, 10);
  assert.equal(cd.label, '还有 10 天');
  assert.equal(countdownInfo(today, today).label, '今天');
});

test('原有 timescape.v1 数据无损升级至 schema v3，保留 ID、关联、完成状态与配色', () => {
  const old = {
    theme: 'dark',
    entries: [
      { id: 'exam', title: '四级考试', kind: 'event', category: '备考', date: today, start: '09:00', end: '11:20', demo: true },
      { id: 'words', title: '背单词', kind: 'task', category: '备考', date: today, start: '', end: '', linkId: 'exam', done: true },
      { id: 'ms-legacy', title: '蓝桥杯省赛', kind: 'milestone', category: '备考', date: '2027-04-12' },
    ],
  };
  const stored = new Map([[STORAGE_KEY, JSON.stringify(old)]]);
  const storage = { getItem: (key) => stored.get(key), setItem: (key, value) => stored.set(key, value) };
  const loaded = loadSchedule(today, storage);
  assert.equal(loaded.schemaVersion, SCHEMA_VERSION);
  assert.equal(loaded.theme, 'dark');
  assert.equal(loaded.entries[0].endDate, today);
  assert.equal(loaded.entries[0].ownerId, 'self');
  assert.ok(PASTEL_COLORS.includes(loaded.entries[0].color));
  assert.deepEqual(loaded.entries[0].subtasks, []);
  assert.equal(loaded.entries[1].allDay, true);
  assert.equal(loaded.entries[1].done, true);
  assert.equal(loaded.entries[1].linkId, 'exam');
  assert.equal(loaded.entries[2].kind, 'event');
  assert.equal(loaded.entries[2].isMilestone, true);
  assert.deepEqual(loaded.goals, []);
  assert.deepEqual(loaded.checkIns, []);
  assert.equal(stored.get(STORAGE_KEY), JSON.stringify(old), 'reading does not overwrite storage');
  saveSchedule(loaded, storage);
  assert.deepEqual(loadSchedule(today, storage), loaded);

  const linkedToMilestone = normalizeSchedule({
    entries: [
      { id: 'ms-1', title: '国赛', kind: 'milestone', category: '备考', date: '2027-09-10' },
      { id: 't-1', title: '组队', kind: 'task', category: '备考', date: today, linkId: 'ms-1' },
    ],
  });
  assert.equal(linkedToMilestone.entries[0].kind, 'event');
  assert.equal(linkedToMilestone.entries[0].isMilestone, true);
  assert.equal(linkedToMilestone.entries[1].linkId, 'ms-1');
});

test('损坏或未知版本数据不被覆盖，非法导入被拒绝', () => {
  let writes = 0;
  const storage = { getItem: () => '{bad', setItem: () => writes++ };
  assert.throws(() => loadSchedule(today, storage));
  assert.equal(writes, 0);
  assert.throws(() => saveSchedule({ entries: [entry(), entry()] }, storage));
  assert.equal(writes, 0);
  assert.throws(() => normalizeSchedule({ schemaVersion: 99, entries: [] }));
  const schedule = normalizeSchedule({ entries: [entry({ kind: 'task', linkId: 'missing' })] });
  assert.equal(schedule.entries[0].linkId, '');
});

test('等待存储锁的各次保存基于最新日程，保留其他窗口的变更', async () => {
  const stored = new Map([[STORAGE_KEY, JSON.stringify({ entries: [] })]]);
  const storage = { getItem: (key) => stored.get(key), setItem: (key, value) => stored.set(key, value) };
  const pending = [];
  const locks = {
    request: (key, apply) => {
      assert.equal(key, STORAGE_KEY);
      return new Promise((resolve) => pending.push(() => resolve(apply())));
    },
  };

  const first = updateSchedule(today, (current) => ({
    ...current,
    theme: 'dark',
    entries: [...current.entries, entry({ id: 'window-a' })],
  }), storage, locks);
  const second = updateSchedule(today, (current) => ({
    ...current,
    entries: [...current.entries, entry({ id: 'window-b' })],
  }), storage, locks);
  pending.forEach((apply) => apply());
  await Promise.all([first, second]);

  const saved = loadSchedule(today, storage);
  assert.equal(saved.theme, 'dark');
  assert.deepEqual(saved.entries.map((item) => item.id), ['window-a', 'window-b']);
});
