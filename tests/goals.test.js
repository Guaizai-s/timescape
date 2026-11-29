import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGoalAutoCompletion,
  computeGoalStats,
  formatDuration,
  normalizeGoal,
  reconcileGoalCompletion,
  validateGoal,
} from '../src/data/goals.js';
import { normalizeSchedule } from '../src/data/repository.js';

const today = '2026-11-27';

test('总次数型目标统计与达标自动流转 completed', () => {
  const goal = normalizeGoal({
    id: 'g-words',
    title: '背单词 3 次',
    category: '备考',
    ruleType: 'total_count',
    targetValue: 3,
    startDate: '2026-11-20',
  });
  assert.equal(validateGoal(goal), '');

  const checkIns = [
    { id: 'c-1', goalId: 'g-words', date: '2026-11-25', createdAt: '2026-11-25T09:00:00Z' },
    { id: 'c-2', goalId: 'g-words', date: '2026-11-26', createdAt: '2026-11-26T09:00:00Z' },
  ];
  const before = computeGoalStats(goal, checkIns, today);
  assert.equal(before.total, 2);
  assert.equal(before.achieved, false);
  assert.equal(before.currentStreak, 2);

  const withThird = [
    ...checkIns,
    { id: 'c-3', goalId: 'g-words', date: '2026-11-27', createdAt: '2026-11-27T09:00:00Z' },
  ];
  const { goals, completed } = applyGoalAutoCompletion([goal], withThird, today, '2026-11-27T10:00:00Z');
  assert.deepEqual(completed, ['g-words']);
  assert.equal(goals[0].status, 'completed');
  assert.equal(goals[0].completedAt, '2026-11-27T10:00:00Z');
  const afterUndo = reconcileGoalCompletion(goals[0], checkIns, today);
  assert.equal(afterUndo.status, 'active');
  assert.equal(afterUndo.completedAt, '');
});

test('总时长型与周期频次型目标计算及达标自动流转准确', () => {
  const durationGoal = normalizeGoal({
    id: 'g-study',
    title: '六级备考累计 120 分钟',
    category: '备考',
    ruleType: 'total_duration',
    targetValue: 120,
    startDate: '2026-11-01',
  });
  assert.equal(formatDuration(45), '45 分钟');
  assert.equal(formatDuration(120), '2 小时');
  assert.equal(formatDuration(90), '1 小时 30 分');

  const durationCheckIns = [
    { id: 'd-1', goalId: 'g-study', date: '2026-11-22', createdAt: '2026-11-22T09:00:00Z', value: 45 },
    { id: 'd-2', goalId: 'g-study', date: '2026-11-24', createdAt: '2026-11-24T09:00:00Z', value: 75 },
  ];
  const durationStats = computeGoalStats(durationGoal, durationCheckIns, today);
  assert.equal(durationStats.valueSum, 120);
  assert.equal(durationStats.achievedValue, 120);
  assert.equal(durationStats.achieved, true);

  const auto = applyGoalAutoCompletion([durationGoal], durationCheckIns, today, '2026-11-27T10:00:00Z');
  assert.deepEqual(auto.completed, ['g-study']);
  assert.equal(auto.goals[0].status, 'completed');

  const freqGoal = normalizeGoal({
    id: 'g-run',
    title: '每周运动 2 次，坚持 2 周',
    category: '生活',
    ruleType: 'weekly_freq',
    targetValue: 2,
    weeklyTarget: 2,
    startDate: '2026-11-01',
  });
  const freqCheckIns = [
    { id: 'f-1', goalId: 'g-run', date: '2026-11-16', createdAt: '2026-11-16T18:00:00Z' },
    { id: 'f-2', goalId: 'g-run', date: '2026-11-18', createdAt: '2026-11-18T18:00:00Z' },
    { id: 'f-3', goalId: 'g-run', date: '2026-11-23', createdAt: '2026-11-23T18:00:00Z' },
    { id: 'f-4', goalId: 'g-run', date: '2026-11-25', createdAt: '2026-11-25T18:00:00Z' },
  ];
  const freqStats = computeGoalStats(freqGoal, freqCheckIns, today);
  assert.equal(freqStats.weeksMet, 2);
  assert.equal(freqStats.achieved, true);
});

test('目标与打卡记录随日程备份完整规范化并去重', () => {
  const normalized = normalizeSchedule({
    entries: [
      { id: 'e-1', title: '六级考试', kind: 'event', isMilestone: true, category: '备考', date: '2027-06-14' },
    ],
    goals: [
      { id: 'g-1', title: '真题冲刺', category: '备考', ruleType: 'total_count', targetValue: 10, linkedEntryId: 'e-1', startDate: '2026-11-01' },
    ],
    checkIns: [
      { id: 'c-1', goalId: 'g-1', date: '2026-11-26', createdAt: '2026-11-26T09:00:00Z', note: '第一套' },
      { id: 'c-2', goalId: 'g-1', date: '2026-11-26', createdAt: '2026-11-26T10:00:00Z', note: '重复同日应去重' },
      { id: 'c-3', goalId: 'missing', date: '2026-11-26', createdAt: '2026-11-26T10:00:00Z' },
    ],
  });
  assert.equal(normalized.goals.length, 1);
  assert.equal(normalized.goals[0].linkedEntryId, 'e-1');
  assert.equal(normalized.checkIns.length, 1);
  assert.equal(normalized.checkIns[0].note, '第一套');
});
