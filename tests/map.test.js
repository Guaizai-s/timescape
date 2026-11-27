import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleEntries, isMilestoneEntry } from '../src/schedule.js';
import { normalizeSchedule } from '../src/data/repository.js';
import {
  DAY_WIDTH,
  getYearOverviewPxPerDay,
  getZoomLevel,
  layoutSchedule,
} from '../src/map/layout.js';

const today = '2026-11-09';
const entries = normalizeSchedule({ entries: exampleEntries(today) }).entries;

test('地图周视图覆盖全部事项，关联待办在父日程/里程碑下方并有连接', () => {
  const layout = layoutSchedule(entries, today);
  assert.equal(layout.level, 'week');
  assert.deepEqual(layout.nodes.map(({ entry }) => entry.id).sort(), entries.map(({ id }) => id).sort());
  const parent = layout.nodes.find(({ entry }) => entry.id === 'demo-exam');
  const child = layout.nodes.find(({ entry }) => entry.id === 'demo-words');
  assert.ok(child.y > parent.y + parent.height);
  assert.ok(child.day < parent.day, 'preparation can happen before the exam');
  assert.deepEqual(layout.links, [{ from: 'demo-exam', to: 'demo-words' }]);
  assert.ok(layout.start <= Math.min(...layout.nodes.map((node) => node.day)));
  assert.ok(layout.end >= Math.max(...layout.nodes.map((node) => node.day + node.width / DAY_WIDTH)));
});

test('同时发生的安排与待办家族不互相遮挡', () => {
  const many = [];
  for (let index = 0; index < 40; index++) {
    many.push({ ...entries[0], id: `event-${index}`, category: index % 2 ? '备考' : '课程', start: '09:00', end: '11:00' });
    for (let child = 0; child < 3; child++) many.push({ ...entries[3], id: `task-${index}-${child}`, category: '生活', linkId: `event-${index}` });
  }
  const layout = layoutSchedule(many, today);
  assert.equal(layout.nodes.length, many.length);
  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      const overlapsX = a.day < b.day + b.width / DAY_WIDTH && b.day < a.day + a.width / DAY_WIDTH;
      const overlapsY = a.y < b.y + b.height && b.y < a.y + a.height;
      assert.ok(!(overlapsX && overlapsY), `${a.entry.id} / ${b.entry.id}`);
    }
  }
  for (let i = 1; i < layout.groups.length; i++) assert.ok(layout.groups[i].y >= layout.groups[i - 1].y + layout.groups[i - 1].height);
});

test('四级语义缩放阈值与跨年响应式默认比例符合规范', () => {
  assert.equal(getZoomLevel(120), 'week');
  assert.equal(getZoomLevel(85), 'week');
  assert.equal(getZoomLevel(50), 'month');
  assert.equal(getZoomLevel(22), 'month');
  assert.equal(getZoomLevel(12), 'quarter');
  assert.equal(getZoomLevel(6.5), 'quarter');
  assert.equal(getZoomLevel(2.0), 'year');
  assert.equal(getZoomLevel(0.85), 'year');

  const mobilePx = getYearOverviewPxPerDay(375);
  const desktopPx = getYearOverviewPxPerDay(1440);
  assert.equal(mobilePx, 0.85);
  assert.equal(desktopPx, 2.6);
  assert.equal(getZoomLevel(mobilePx), 'year');
  assert.equal(getZoomLevel(desktopPx), 'year');
});

test('月视图（22~85 px/day）：常规事项折叠为紧凑胶囊，里程碑带提前备考光带且互不重叠', () => {
  const pxPerDay = 40;
  const layout = layoutSchedule(entries, today, { pxPerDay });
  assert.equal(layout.level, 'month');
  assert.equal(layout.nodes.length, entries.length);

  const regularNodes = layout.nodes.filter((n) => !n.isMilestone);
  const milestoneNodes = layout.nodes.filter((n) => n.isMilestone);
  assert.ok(regularNodes.every((n) => n.displayMode === 'capsule'));
  assert.ok(milestoneNodes.every((n) => n.displayMode === 'milestone-card'));
  assert.ok(layout.prepBands.length >= milestoneNodes.length);

  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      const overlapsX = a.day < b.day + b.spanDays && b.day < a.day + a.spanDays;
      const overlapsY = a.y < b.y + b.height && b.y < a.y + a.height;
      assert.ok(!(overlapsX && overlapsY), `month collision: ${a.entry.id} / ${b.entry.id}`);
    }
  }
});

test('季视图（6.5~22 px/day）：里程碑缩小为轻量小标签锚定时间轴，日常聚合为双周密度热力条', () => {
  const pxPerDay = 12;
  const layout = layoutSchedule(entries, today, { pxPerDay });
  assert.equal(layout.level, 'quarter');

  const expectedMilestones = entries.filter((e) => isMilestoneEntry(e));
  assert.equal(layout.nodes.length, expectedMilestones.length);
  assert.ok(layout.nodes.every((n) => n.displayMode === 'quarter-tag' && n.height <= 36));
  assert.equal(layout.anchors.length, expectedMilestones.length);
  assert.ok(layout.heatbars.length > 0);
  assert.ok(layout.heatbars.every((h) => h.bucketType === 'biweekly' && h.targetPxPerDay >= 85));

  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      const overlapsX = a.day < b.day + b.spanDays && b.day < a.day + a.spanDays;
      const overlapsY = a.y < b.y + b.height && b.y < a.y + a.height;
      assert.ok(!(overlapsX && overlapsY), `quarter tag collision: ${a.entry.id} / ${b.entry.id}`);
    }
  }
});

test('年/跨年视图（<6.5 px/day）：不显示卡片，仅保留纯横向磨砂长条自动分行防碰撞，日常聚合为月度热力条', () => {
  for (const pxPerDay of [0.85, 1.8]) {
    const layout = layoutSchedule(entries, today, { pxPerDay });
    assert.equal(layout.level, 'year');
    assert.equal(layout.groups.length, 0);

    const expectedMilestones = entries.filter((e) => isMilestoneEntry(e));
    assert.equal(layout.nodes.length, expectedMilestones.length);
    assert.ok(layout.nodes.every((n) => n.displayMode === 'year-bar' && n.width >= 28));
    assert.ok(layout.nodes.every((n) => ['inside', 'right'].includes(n.labelPlacement)));
    assert.ok(layout.heatbars.length > 0);
    assert.ok(layout.heatbars.every((h) => h.bucketType === 'monthly'));

    for (let i = 0; i < layout.nodes.length; i++) {
      for (let j = i + 1; j < layout.nodes.length; j++) {
        const a = layout.nodes[i];
        const b = layout.nodes[j];
        const overlapsX = a.day < b.day + b.occupiedSpanDays && b.day < a.day + a.occupiedSpanDays;
        const overlapsY = a.y < b.y + b.height && b.y < a.y + a.height;
        assert.ok(!(overlapsX && overlapsY), `year bar collision (${pxPerDay}px/d): ${a.entry.id} / ${b.entry.id}`);
      }
    }
  }
});

test('准备期色带不与前方卡片重叠，且显式 prepDays=0 在季/年视图不被回退为 30 天', () => {
  const pair = normalizeSchedule({
    entries: [
      { id: 'early', title: '早期安排', kind: 'event', category: '备考', date: '2026-11-10', allDay: true },
      { id: 'exam-prep', title: '六级冲刺', kind: 'event', isMilestone: true, category: '备考', date: '2026-11-25', allDay: true, prepDays: 20 },
      { id: 'exam-zero', title: '随堂测验', kind: 'event', isMilestone: true, category: '备考', date: '2026-12-20', allDay: true, prepDays: 0 },
    ],
  }).entries;

  const monthLayout = layoutSchedule(pair, today, { pxPerDay: 40 });
  const earlyNode = monthLayout.nodes.find((n) => n.entry.id === 'early');
  const prepNode = monthLayout.nodes.find((n) => n.entry.id === 'exam-prep');
  // prepStartDay of exam-prep (Nov 5) precedes early (Nov 10), so they must occupy different rows
  assert.notEqual(earlyNode.y, prepNode.y);

  const quarterLayout = layoutSchedule(pair, today, { pxPerDay: 12 });
  const zeroQuarter = quarterLayout.nodes.find((n) => n.entry.id === 'exam-zero');
  assert.equal(zeroQuarter.prepDays, 0);

  const yearLayout = layoutSchedule(pair, today, { pxPerDay: 1.5 });
  const zeroYear = yearLayout.nodes.find((n) => n.entry.id === 'exam-zero');
  assert.equal(zeroYear.prepDays, 0);
});

test('空地图有有效范围和可用的二维空间', () => {
  const layout = layoutSchedule([], today);
  assert.equal(layout.nodes.length, 0);
  assert.ok(layout.end > layout.start);
  assert.ok(layout.height > 0);
});
