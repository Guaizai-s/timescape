import {
  categories,
  countdownInfo,
  dateFromDay,
  dayNumber,
  displayInterval,
  entryInterval,
  isMilestoneEntry,
  shortDateLabel,
  startOfWeek,
} from '../schedule.js';

export const DAY_WIDTH = 160;
export const CARD_WIDTH = 164;
export const NODE_HEIGHT = 56;
const CHILD_HEIGHT = 46;
const GAP = 20;

export const ZOOM_THRESHOLDS = {
  week: 85,
  month: 22,
  quarter: 6.5,
};

export function getZoomLevel(pxPerDay = DAY_WIDTH) {
  if (pxPerDay >= ZOOM_THRESHOLDS.week) return 'week';
  if (pxPerDay >= ZOOM_THRESHOLDS.month) return 'month';
  if (pxPerDay >= ZOOM_THRESHOLDS.quarter) return 'quarter';
  return 'year';
}

export function getYearOverviewPxPerDay(viewportWidth = 1024) {
  const safeWidth = Math.max(280, Number(viewportWidth) || 1024);
  return Math.max(0.85, Math.min(2.6, (safeWidth - 40) / 425));
}

export function mapEntryTitle(entry) {
  return entry.demo ? `示例 · ${entry.title}` : entry.title;
}

export function estimateTextWidth(text = '', fontSize = 12) {
  let total = 0;
  for (const ch of String(text)) {
    total += ch.charCodeAt(0) > 0xff ? fontSize * 1.02 : fontSize * 0.58;
  }
  return Math.ceil(total);
}

function buildHeatbars(regularEntries, today, level) {
  if (!regularEntries.length) return [];
  const buckets = new Map();
  if (level === 'quarter') {
    const anchorDay = dayNumber(startOfWeek(today));
    for (const entry of regularEntries) {
      const span = entryInterval(entry);
      const firstDay = Math.floor(span.start);
      const lastDay = Math.max(firstDay, Math.ceil(span.end) - 1);
      const visited = new Set();
      for (let d = firstDay; d <= lastDay; d++) {
        const index = Math.floor((d - anchorDay) / 14);
        if (visited.has(index)) continue;
        visited.add(index);
        const start = anchorDay + index * 14;
        const end = start + 14;
        const key = `biweek-${start}`;
        const existing = buckets.get(key) || {
          id: key,
          bucketType: 'biweekly',
          start,
          end,
          count: 0,
          targetPxPerDay: 108,
          label: `${shortDateLabel(dateFromDay(start))}–${shortDateLabel(dateFromDay(end - 1))}`,
        };
        existing.count += 1;
        buckets.set(key, existing);
      }
    }
  } else {
    for (const entry of regularEntries) {
      const span = entryInterval(entry);
      const firstDay = Math.floor(span.start);
      const lastDay = Math.max(firstDay, Math.ceil(span.end) - 1);
      const visited = new Set();
      for (let d = firstDay; d <= lastDay; d++) {
        const ym = dateFromDay(d).slice(0, 7);
        if (visited.has(ym)) continue;
        visited.add(ym);
        const [yearNum, monthNum] = ym.split('-').map(Number);
        const start = dayNumber(`${ym}-01`);
        const nextYear = monthNum === 12 ? yearNum + 1 : yearNum;
        const nextMonth = monthNum === 12 ? 1 : monthNum + 1;
        const end = dayNumber(`${String(nextYear).padStart(4, '0')}-${String(nextMonth).padStart(2, '0')}-01`);
        const existing = buckets.get(ym) || {
          id: `month-${ym}`,
          bucketType: 'monthly',
          start,
          end,
          count: 0,
          targetPxPerDay: 42,
          label: `${yearNum}年${monthNum}月`,
        };
        existing.count += 1;
        buckets.set(ym, existing);
      }
    }
  }
  const list = [...buckets.values()].sort((a, b) => a.start - b.start);
  const maxCount = Math.max(1, ...list.map((b) => b.count));
  return list.map((b) => ({
    ...b,
    intensity: Math.max(0.22, Math.min(1, b.count / maxCount)),
  }));
}

function layoutSwimlanes(entries, today, pxPerDay, level) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const children = new Map();
  for (const entry of entries) {
    const parent = byId.get(entry.linkId);
    if (entry.kind !== 'task' || !parent || (parent.kind !== 'event' && !isMilestoneEntry(parent))) continue;
    if (!children.has(entry.linkId)) children.set(entry.linkId, []);
    children.get(entry.linkId).push(entry);
  }
  const roots = entries.filter((entry) => {
    if (entry.kind !== 'task') return true;
    const parent = byId.get(entry.linkId);
    return !parent || (parent.kind !== 'event' && !isMilestoneEntry(parent));
  });

  const nodes = [];
  const groups = [];
  const links = [];
  const prepBands = [];
  const gapPx = level === 'month' ? 12 : GAP;
  let y = 0;

  const makeSwimlaneNode = (entry, parentId = null) => {
    // Untimed points get a minimum visible duration instead of a 1-minute sliver.
    const interval = displayInterval(entry);
    const milestone = isMilestoneEntry(entry);
    const countdown = milestone ? countdownInfo(entry.date, today) : null;
    let displayMode = 'card';
    let height = parentId ? CHILD_HEIGHT : NODE_HEIGHT;
    let minWidthPx = CARD_WIDTH;

    if (level === 'month') {
      if (milestone && !parentId) {
        displayMode = 'milestone-card';
        height = 50;
        const badgeText = countdown ? countdown.shortLabel : '';
        minWidthPx = Math.max(146, Math.min(240, estimateTextWidth(mapEntryTitle(entry), 13) + estimateTextWidth(badgeText, 11) + 52));
      } else {
        displayMode = 'capsule';
        height = parentId ? 28 : 32;
        minWidthPx = Math.max(88, Math.min(184, estimateTextWidth(mapEntryTitle(entry), 12) + 28));
      }
    } else if (milestone && !parentId) {
      displayMode = 'milestone-card';
      height = NODE_HEIGHT;
      minWidthPx = Math.max(CARD_WIDTH, Math.min(260, estimateTextWidth(mapEntryTitle(entry), 13) + 96));
    }

    const width = Math.max(minWidthPx, (interval.end - interval.start) * pxPerDay);
    const spanDays = width / pxPerDay;
    const prepDays = milestone && !parentId ? Math.max(0, Number(entry.prepDays ?? 0)) : 0;
    const prepStartDay = prepDays > 0 ? interval.start - prepDays : interval.start;

    return {
      entry,
      parentId,
      displayMode,
      isMilestone: milestone,
      countdown,
      day: interval.start,
      end: interval.end,
      width,
      spanDays,
      height,
      prepDays,
      prepStartDay,
      y: 0,
    };
  };

  for (const category of categories) {
    const categoryRoots = roots.filter((entry) => entry.category === category);
    if (!categoryRoots.length && entries.length) continue;

    const bundles = categoryRoots.map((entry) => {
      const root = makeSwimlaneNode(entry);
      const childNodes = (children.get(entry.id) || [])
        .map((child) => makeSwimlaneNode(child, entry.id))
        .sort((a, b) => a.day - b.day || a.entry.id.localeCompare(b.entry.id));

      const childRowHeight = level === 'month' ? 28 : CHILD_HEIGHT;
      const childTracks = [];
      for (const child of childNodes) {
        let lane = childTracks.findIndex((end) => child.day >= end + gapPx / pxPerDay);
        if (lane < 0) lane = childTracks.length;
        childTracks[lane] = child.day + child.spanDays;
        child.y = root.height + gapPx + lane * (childRowHeight + gapPx);
      }
      const all = [root, ...childNodes];
      return {
        root,
        nodes: all,
        // Preparation bands extend left of the card; they must reserve lane space too.
        start: Math.min(...all.map((node) => Math.min(node.day, node.prepStartDay))),
        end: Math.max(...all.map((node) => node.day + node.spanDays)),
        height: childTracks.length
          ? root.height + gapPx + childTracks.length * (childRowHeight + gapPx) - gapPx
          : root.height,
      };
    }).sort((a, b) => a.start - b.start || a.root.entry.id.localeCompare(b.root.entry.id));

    const tracks = [];
    for (const bundle of bundles) {
      let lane = tracks.findIndex((track) => bundle.start >= track.end + gapPx / pxPerDay);
      if (lane < 0) {
        lane = tracks.length;
        tracks.push({ end: -Infinity, height: 0 });
      }
      tracks[lane].end = bundle.end;
      tracks[lane].height = Math.max(tracks[lane].height, bundle.height);
      bundle.lane = lane;
    }

    const groupY = y;
    y += 28;
    const trackY = tracks.map((track) => {
      const value = y;
      y += track.height + gapPx;
      return value;
    });
    if (!tracks.length) y += 52;

    for (const bundle of bundles) {
      for (const node of bundle.nodes) {
        node.y += trackY[bundle.lane];
        nodes.push(node);
        if (node.parentId) links.push({ from: node.parentId, to: node.entry.id });
        if (node.isMilestone && node.prepDays > 0 && !node.parentId) {
          prepBands.push({
            entryId: node.entry.id,
            color: node.entry.color,
            startDay: node.prepStartDay,
            endDay: Math.max(node.end, node.day + 1),
            y: node.y + node.height - 4,
          });
        }
      }
    }

    groups.push({
      category,
      y: groupY,
      height: y - groupY,
      nodes: bundles.flatMap((bundle) => bundle.nodes),
    });
    y += 18;
  }

  const current = dayNumber(today);
  const start = Math.min(current, ...nodes.map((node) => Math.min(node.day, node.prepStartDay ?? node.day)));
  const end = Math.max(current + 1, ...nodes.map((node) => node.day + node.spanDays));
  return {
    level,
    pxPerDay,
    nodes,
    groups,
    links,
    prepBands,
    anchors: [],
    heatbars: [],
    height: Math.max(240, y),
    start: start - 0.25,
    end: Math.max(end + 0.25, start + 2),
  };
}

function layoutQuarter(entries, today, pxPerDay) {
  const referenceYear = today.slice(0, 4);
  const milestones = entries
    .filter((entry) => isMilestoneEntry(entry))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const regulars = entries.filter((entry) => !isMilestoneEntry(entry));
  const heatbars = buildHeatbars(regulars, today, 'quarter');

  const tagHeight = 32;
  const laneGap = 14;
  const lanes = [];
  const nodes = [];
  const anchors = [];

  for (const entry of milestones) {
    const interval = entryInterval(entry);
    const countdown = countdownInfo(entry.date, today);
    const shortDate = shortDateLabel(entry.date, referenceYear);
    const width = Math.max(
      124,
      Math.min(
        260,
        estimateTextWidth(mapEntryTitle(entry), 12)
          + estimateTextWidth(shortDate, 11)
          + estimateTextWidth(countdown.shortLabel, 11)
          + 46,
      ),
    );
    const spanDays = width / pxPerDay;
    const anchorDay = interval.start + 0.5;
    const tagStartDay = anchorDay - spanDays * 0.5;
    // ?? keeps an explicit 0 (no preparation) instead of falling back to 30 days.
    const prepDays = Math.max(0, Number(entry.prepDays ?? 30));
    const prepStartDay = interval.start - prepDays;
    const prepEndDay = Math.max(interval.end, interval.start + 1);

    let lane = lanes.findIndex((endDay) => tagStartDay >= endDay + 10 / pxPerDay);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = tagStartDay + spanDays;

    const y = 20 + lane * (tagHeight + laneGap);
    const node = {
      entry,
      parentId: null,
      displayMode: 'quarter-tag',
      isMilestone: true,
      countdown,
      shortDate,
      anchorDay,
      day: tagStartDay,
      end: interval.end,
      width,
      spanDays,
      height: tagHeight,
      prepDays,
      prepStartDay,
      prepEndDay,
      y,
    };
    nodes.push(node);
    anchors.push({
      entryId: entry.id,
      color: entry.color,
      anchorDay,
      tagBottomY: y + tagHeight,
      prepStartDay,
      prepEndDay,
    });
  }

  const tagsZoneHeight = Math.max(120, 28 + lanes.length * (tagHeight + laneGap) + 28);
  const baselineY = tagsZoneHeight + 14;
  for (const anchor of anchors) anchor.baselineY = baselineY;

  const current = dayNumber(today);
  const allStarts = [
    current,
    ...nodes.map((n) => Math.min(n.day, n.prepStartDay)),
    ...heatbars.map((h) => h.start),
  ];
  const allEnds = [
    current + 90,
    ...nodes.map((n) => Math.max(n.day + n.spanDays, n.prepEndDay)),
    ...heatbars.map((h) => h.end),
  ];
  const start = Math.min(...allStarts);
  const end = Math.max(...allEnds);

  return {
    level: 'quarter',
    pxPerDay,
    nodes,
    groups: [],
    links: [],
    prepBands: [],
    anchors,
    heatbars,
    baselineY,
    height: Math.max(240, baselineY + 56),
    start: start - 3,
    end: Math.max(end + 3, start + 30),
  };
}

function layoutYear(entries, today, pxPerDay) {
  const referenceYear = today.slice(0, 4);
  const milestones = entries
    .filter((entry) => isMilestoneEntry(entry))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const regulars = entries.filter((entry) => !isMilestoneEntry(entry));
  const heatbars = buildHeatbars(regulars, today, 'year');

  const barHeight = 26;
  const rowGap = 12;
  const minBarPx = 28;
  const lanes = [];
  const nodes = [];

  const prepared = milestones.map((entry) => {
    const interval = entryInterval(entry);
    const targetDay = Math.max(interval.start + 0.5, interval.end - 0.5);
    const prepDays = Math.max(0, Number(entry.prepDays ?? 30));
    const durationDays = Math.max(0, interval.end - interval.start - 1);
    const barWidthPx = Math.max(minBarPx, (prepDays + durationDays) * pxPerDay);
    const barSpanDays = barWidthPx / pxPerDay;
    const barStartDay = targetDay - barSpanDays;
    const shortDate = shortDateLabel(entry.date, referenceYear);
    const labelText = `${mapEntryTitle(entry)} ${shortDate}`;
    const labelWidthPx = estimateTextWidth(labelText, 12) + 18;
    const labelPlacement = barWidthPx >= labelWidthPx + 24 ? 'inside' : 'right';
    const occupiedWidthPx = labelPlacement === 'inside'
      ? barWidthPx
      : barWidthPx + 8 + labelWidthPx;
    const occupiedEndDay = barStartDay + occupiedWidthPx / pxPerDay;

    return {
      entry,
      shortDate,
      countdown: countdownInfo(entry.date, today),
      targetDay,
      barStartDay,
      barEndDay: targetDay,
      barWidthPx,
      barSpanDays,
      labelPlacement,
      labelWidthPx,
      occupiedStartDay: barStartDay,
      occupiedEndDay,
      prepDays,
      end: interval.end,
    };
  }).sort((a, b) => a.occupiedStartDay - b.occupiedStartDay || a.targetDay - b.targetDay);

  for (const item of prepared) {
    let lane = lanes.findIndex((laneEnd) => item.occupiedStartDay >= laneEnd + 14 / pxPerDay);
    if (lane < 0) lane = lanes.length;
    lanes[lane] = item.occupiedEndDay;

    nodes.push({
      entry: item.entry,
      parentId: null,
      displayMode: 'year-bar',
      isMilestone: true,
      shortDate: item.shortDate,
      countdown: item.countdown,
      labelPlacement: item.labelPlacement,
      labelWidthPx: item.labelWidthPx,
      anchorDay: item.targetDay,
      day: item.barStartDay,
      end: item.barEndDay,
      width: item.barWidthPx,
      occupiedWidthPx: item.labelPlacement === 'inside' ? item.barWidthPx : item.barWidthPx + 8 + item.labelWidthPx,
      spanDays: item.barSpanDays,
      occupiedSpanDays: item.occupiedEndDay - item.occupiedStartDay,
      height: barHeight,
      prepDays: item.prepDays,
      y: 20 + lane * (barHeight + rowGap),
    });
  }

  const current = dayNumber(today);
  const nextYearEnd = dayNumber(`${Number(referenceYear) + 1}-12-31`);
  const allStarts = [
    current - 20,
    ...nodes.map((n) => n.day),
    ...heatbars.map((h) => h.start),
  ];
  const allEnds = [
    nextYearEnd,
    ...nodes.map((n) => n.day + n.occupiedSpanDays),
    ...heatbars.map((h) => h.end),
  ];
  const start = Math.min(...allStarts);
  const end = Math.max(...allEnds);

  return {
    level: 'year',
    pxPerDay,
    nodes,
    groups: [],
    links: [],
    prepBands: [],
    anchors: [],
    heatbars,
    height: Math.max(220, 32 + lanes.length * (barHeight + rowGap) + 56),
    start: start - 7,
    end: Math.max(end + 7, start + 180),
  };
}

export function layoutSchedule(entries, today, options = {}) {
  const pxPerDay = typeof options === 'number'
    ? options
    : Number.isFinite(options?.pxPerDay)
      ? options.pxPerDay
      : DAY_WIDTH;
  const level = options?.level || getZoomLevel(pxPerDay);

  if (level === 'year') return layoutYear(entries, today, pxPerDay);
  if (level === 'quarter') return layoutQuarter(entries, today, pxPerDay);
  return layoutSwimlanes(entries, today, pxPerDay, level);
}
