import {
  countdownInfo,
  dateFromDay,
  dateKey,
  dayNumber,
  isDateKey,
  isMilestoneEntry,
  shortDateLabel,
  startOfWeek,
  timeLabel,
  weekdays,
} from '../schedule.js';
import {
  DAY_WIDTH,
  getYearOverviewPxPerDay,
  getZoomLevel,
  layoutSchedule,
  mapEntryTitle,
} from './layout.js';

const MIN_PX_PER_DAY = 0.45;
const MAX_PX_PER_DAY = 320;
const MIN_DAY = dayNumber('0001-01-01');
const MAX_DAY = dayNumber('9999-12-31');
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const svgNS = 'http://www.w3.org/2000/svg';

const LEVEL_PRESET_PX = {
  week: 112,
  month: 38,
  quarter: 12,
};

const VECTOR_ICONS = {
  milestone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" x2="4" y1="22" y2="15"/></svg>',
  notice: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  taskDone: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>',
  taskTodo: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>',
  event: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/></svg>',
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svg(tag, attributes = {}) {
  const node = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

const isForeign = (entry) => Boolean(entry.ownerId && entry.ownerId !== 'self');

export class ScheduleMap {
  constructor(panel, { onOpenEntry, onSelectDate, onDateChange, onLevelChange } = {}) {
    this.panel = panel;
    this.viewport = panel.querySelector('#schedule-map');
    this.onOpenEntry = onOpenEntry || (() => {});
    this.onSelectDate = onSelectDate || (() => {});
    this.onDateChange = onDateChange || (() => {});
    this.onLevelChange = onLevelChange || (() => {});
    this.entries = [];
    this.entriesVersion = 0;
    this.layoutCache = new Map();
    this.layout = layoutSchedule([], dateKey());
    this.camera = null;
    this.lastReportedLevel = '';
    this.pointers = new Map();
    this.buttons = new Map();
    this.frame = 0;
    this.flyFrame = 0;
    this.highlightId = '';
    this.highlightTimer = 0;
    // Every DOM listener is registered with this signal so destroy() removes all of them.
    this.listeners = new AbortController();
    const { signal } = this.listeners;

    this.background = svg('svg', { class: 'map-background', 'aria-hidden': 'true' });
    this.connectors = svg('svg', { class: 'map-connections', 'aria-hidden': 'true' });
    this.nodeLayer = element('div', 'map-nodes');
    this.labels = element('div', 'map-group-labels');
    this.axis = element('div', 'map-axis');
    this.axis.setAttribute('aria-label', '时间刻度尺');
    this.heatStrip = element('div', 'map-heat-strip');
    this.heatStrip.setAttribute('aria-label', '安排数量');
    this.emptyHint = element('div', 'map-empty-hint');
    this.emptyHint.hidden = true;

    this.viewport.append(
      this.background,
      this.connectors,
      this.nodeLayer,
      this.heatStrip,
      this.labels,
      this.axis,
      this.emptyHint,
    );

    const zoomInBtn = panel.querySelector('#map-zoom-in');
    const zoomOutBtn = panel.querySelector('#map-zoom-out');
    zoomInBtn?.addEventListener('click', () => this.zoomBy(1.55), { signal });
    zoomOutBtn?.addEventListener('click', () => this.zoomBy(1 / 1.55), { signal });

    this.viewport.addEventListener('wheel', (event) => this.wheel(event), { passive: false, signal });
    this.viewport.addEventListener('pointerdown', (event) => this.pointerDown(event), { signal });
    this.viewport.addEventListener('pointermove', (event) => this.pointerMove(event), { signal });
    this.viewport.addEventListener('pointerup', (event) => this.pointerUp(event), { signal });
    this.viewport.addEventListener('pointercancel', (event) => this.pointerUp(event, true), { signal });
    this.viewport.addEventListener('click', (event) => {
      const control = event.target.closest('button');
      if (!control) return;
      event.preventDefault();
      if (event.detail === 0) this.activate(control.dataset);
    }, { signal });
    this.viewport.addEventListener('keydown', (event) => this.keyDown(event), { signal });

    this.observer = new ResizeObserver(() => {
      if (!this.viewport.clientWidth || !this.viewport.clientHeight) return;
      if (!this.camera) this.resetCrossYearCamera(false);
      else this.queueRender();
    });
    this.observer.observe(this.viewport);
  }

  destroy() {
    this.cancelFly();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    clearTimeout(this.highlightTimer);
    this.listeners.abort();
    this.observer?.disconnect();
    this.observer = null;
    this.pointers.clear();
    this.buttons.clear();
    this.layoutCache.clear();
    this.viewport?.replaceChildren();
  }

  /**
   * Layout only depends on entries, today, level and scale, so pure panning reuses
   * the cached result instead of re-running the packing algorithm every frame.
   */
  getLayout(pxPerDay, level = getZoomLevel(pxPerDay), today = dateKey()) {
    const key = `${this.entriesVersion}|${today}|${level}|${pxPerDay}`;
    let layout = this.layoutCache.get(key);
    if (!layout) {
      layout = layoutSchedule(this.entries, today, { pxPerDay, level });
      if (this.layoutCache.size > 6) this.layoutCache.delete(this.layoutCache.keys().next().value);
      this.layoutCache.set(key, layout);
    }
    return layout;
  }

  /** Keeps the same relative vertical position (anchored at screen y) across zoom levels. */
  scrollForScale(nextPx, anchorScreenY) {
    if (!this.camera) return 0;
    const prevLevel = this.currentLevel();
    const nextLevel = getZoomLevel(nextPx);
    if (prevLevel === nextLevel) return this.camera.scrollY;
    const before = this.getLayout(this.camera.pxPerDay, prevLevel);
    const after = this.getLayout(nextPx, nextLevel);
    const sizeBefore = this.geometry(prevLevel);
    const sizeAfter = this.geometry(nextLevel);
    const localBefore = (anchorScreenY ?? sizeBefore.top + sizeBefore.contentHeight / 2) - sizeBefore.top;
    const localAfter = (anchorScreenY ?? sizeAfter.top + sizeAfter.contentHeight / 2) - sizeAfter.top;
    const ratio = before.height > 0 ? clamp((this.camera.scrollY + localBefore) / before.height, 0, 1) : 0;
    return Math.max(0, ratio * after.height - localAfter);
  }

  geometry(level = this.currentLevel()) {
    const width = this.viewport.clientWidth;
    const height = this.viewport.clientHeight;
    const hasSwimlanes = level === 'week' || level === 'month';
    const left = hasSwimlanes ? (width <= 480 ? 48 : 62) : 0;
    const topSafe = 68; // Clears floating 48px glass topbar
    const axisHeight = 38;
    const top = topSafe + axisHeight;
    const dockReserve = 92; // Clears floating bottom glass Dock
    const heatHeight = level === 'quarter' || level === 'year' ? 44 : 0;
    const bottom = dockReserve + heatHeight;
    return {
      width,
      height,
      left,
      topSafe,
      axisHeight,
      top,
      bottom,
      heatHeight,
      dockReserve,
      contentWidth: Math.max(0, width - left),
      contentHeight: Math.max(0, height - top - bottom),
    };
  }

  currentLevel() {
    return getZoomLevel(this.camera?.pxPerDay ?? getYearOverviewPxPerDay(this.viewport.clientWidth));
  }

  computeCrossYearTarget(today = dateKey()) {
    const width = this.viewport.clientWidth || window.innerWidth || 1024;
    const pxPerDay = getYearOverviewPxPerDay(width);
    const todayDay = dayNumber(today);
    const visibleDays = Math.max(120, width / pxPerDay);
    // Anchor today slightly inside the left ~12% so user sees from recent weeks through end of next year
    const centerDay = todayDay - visibleDays * 0.1 + visibleDays * 0.5;
    return { day: centerDay, pxPerDay, scrollY: 0 };
  }

  resetCrossYearCamera(animate = false) {
    const today = dateKey();
    const target = this.computeCrossYearTarget(today);
    if (animate && this.camera) {
      this.flyTo({ ...target, selectedDate: today });
      return;
    }
    this.cancelFly();
    this.camera = { ...target };
    this.queueRender();
  }

  update(entries) {
    if (entries !== this.entries) {
      this.entries = entries;
      this.entriesVersion += 1;
      this.layoutCache.clear();
    }
    if (!this.camera && this.viewport.clientWidth > 0) {
      this.camera = this.computeCrossYearTarget(dateKey());
    }
    this.queueRender();
  }

  cancelFly() {
    if (this.flyFrame) {
      cancelAnimationFrame(this.flyFrame);
      this.flyFrame = 0;
    }
  }

  flyTo({ day, pxPerDay, scrollY, selectedDate }, duration = 250) {
    if (!this.camera) {
      this.camera = {
        day: day ?? dayNumber(dateKey()) + 0.5,
        pxPerDay: clamp(pxPerDay ?? LEVEL_PRESET_PX.month, MIN_PX_PER_DAY, MAX_PX_PER_DAY),
        scrollY: scrollY ?? 0,
      };
      this.queueRender();
      return;
    }

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const targetDay = clamp(day ?? this.camera.day, MIN_DAY, MAX_DAY);
    const focusDate = selectedDate ?? dateFromDay(Math.floor(targetDay));
    const targetPx = clamp(pxPerDay ?? this.camera.pxPerDay, MIN_PX_PER_DAY, MAX_PX_PER_DAY);
    const targetScrollY = scrollY ?? this.camera.scrollY;

    this.cancelFly();
    if (prefersReduced || duration <= 0) {
      this.camera.day = targetDay;
      this.camera.pxPerDay = targetPx;
      this.camera.scrollY = targetScrollY;
      this.onDateChange(focusDate);
      this.queueRender();
      return;
    }

    const startDay = this.camera.day;
    const startLogPx = Math.log(this.camera.pxPerDay);
    const endLogPx = Math.log(targetPx);
    const startScrollY = this.camera.scrollY;
    const startTime = performance.now();

    const step = (now) => {
      const progress = clamp((now - startTime) / duration, 0, 1);
      const eased = 1 - Math.pow(1 - progress, 3.2);
      this.camera.day = startDay + (targetDay - startDay) * eased;
      this.camera.pxPerDay = Math.exp(startLogPx + (endLogPx - startLogPx) * eased);
      this.camera.scrollY = startScrollY + (targetScrollY - startScrollY) * eased;
      this.render();
      if (progress < 1) {
        this.flyFrame = requestAnimationFrame(step);
      } else {
        this.flyFrame = 0;
        this.onDateChange(focusDate);
      }
    };
    this.flyFrame = requestAnimationFrame(step);
  }

  setPresetLevel(level) {
    if (!this.camera) this.resetCrossYearCamera(false);
    if (level === 'year') {
      this.resetCrossYearCamera(true);
      return;
    }
    const targetPx = LEVEL_PRESET_PX[level] || LEVEL_PRESET_PX.month;
    const todayDay = dayNumber(dateKey()) + 0.5;
    const size = this.geometry(this.currentLevel());
    const halfSpan = size.contentWidth / (2 * (this.camera?.pxPerDay || targetPx));
    const todayVisible = this.camera && Math.abs(this.camera.day - todayDay) <= halfSpan;
    const anchorDay = todayVisible ? todayDay : (this.camera?.day ?? todayDay);
    this.flyTo({ day: anchorDay, pxPerDay: targetPx, scrollY: this.scrollForScale(targetPx) });
  }

  goToday() {
    const today = dateKey();
    if (!this.camera) {
      this.resetCrossYearCamera(false);
      return;
    }
    if (this.currentLevel() === 'year') {
      this.resetCrossYearCamera(true);
    } else {
      this.flyTo({ day: dayNumber(today) + 0.5, pxPerDay: this.camera.pxPerDay, scrollY: 0 });
    }
    this.onDateChange(today);
  }

  focusDate(date, targetPxPerDay) {
    if (!isDateKey(date)) return;
    if (!this.camera) this.resetCrossYearCamera(false);
    this.flyTo({
      day: dayNumber(date) + 0.5,
      pxPerDay: targetPxPerDay ?? Math.max(this.camera.pxPerDay, LEVEL_PRESET_PX.week),
      scrollY: 0,
    });
    this.onDateChange(date);
  }

  focusEntry(id) {
    const entry = this.entries.find((item) => item.id === id);
    if (!entry) return;
    if (!this.camera) this.resetCrossYearCamera(false);
    const targetPx = Math.max(this.camera.pxPerDay, isMilestoneEntry(entry) ? 42 : LEVEL_PRESET_PX.week);
    const previewLayout = this.getLayout(targetPx);
    const node = previewLayout.nodes.find((item) => item.entry.id === id);
    const size = this.geometry(getZoomLevel(targetPx));
    const scrollY = node ? Math.max(0, node.y - size.contentHeight * 0.32) : 0;

    clearTimeout(this.highlightTimer);
    this.highlightId = id;
    this.highlightTimer = setTimeout(() => {
      this.highlightId = '';
      this.queueRender();
    }, 1800);

    this.flyTo({
      day: dayNumber(entry.date) + 0.5,
      pxPerDay: targetPx,
      scrollY,
    });
  }

  focusGroup(category) {
    const group = this.layout.groups.find((item) => item.category === category);
    if (!group || !this.camera) return;
    const first = group.nodes.length ? Math.min(...group.nodes.map((node) => node.day)) : dayNumber(dateKey());
    const last = group.nodes.length ? Math.max(...group.nodes.map((node) => node.day + node.spanDays)) : first + 5;
    const size = this.geometry('week');
    const targetPx = clamp((size.contentWidth - 48) / Math.max(2, last - first), 26, 150);
    this.flyTo({
      day: (first + last) / 2,
      pxPerDay: targetPx,
      scrollY: Math.max(0, group.y - 12),
    });
  }

  zoomBy(factor, anchor) {
    if (!this.camera) return;
    if (!anchor) {
      this.flyTo({
        day: this.camera.day,
        pxPerDay: clamp(this.camera.pxPerDay * factor, MIN_PX_PER_DAY, MAX_PX_PER_DAY),
      }, 240);
      return;
    }
    this.zoomImmediate(this.camera.pxPerDay * factor, anchor);
  }

  zoomImmediate(nextPxPerDay, anchor) {
    if (!this.camera) return;
    this.cancelFly();
    const prevLevel = this.currentLevel();
    const sizeBefore = this.geometry(prevLevel);
    const point = anchor || {
      x: sizeBefore.left + sizeBefore.contentWidth / 2,
      y: sizeBefore.top + sizeBefore.contentHeight / 2,
    };
    const nextPx = clamp(nextPxPerDay, MIN_PX_PER_DAY, MAX_PX_PER_DAY);
    const nextLevel = getZoomLevel(nextPx);
    const sizeAfter = this.geometry(nextLevel);

    const dxBefore = point.x - sizeBefore.left - sizeBefore.contentWidth / 2;
    const anchorDay = this.camera.day + dxBefore / this.camera.pxPerDay;
    const dxAfter = point.x - sizeAfter.left - sizeAfter.contentWidth / 2;

    const nextScrollY = this.scrollForScale(nextPx, point.y);
    this.camera.day = clamp(anchorDay - dxAfter / nextPx, MIN_DAY, MAX_DAY);
    this.camera.pxPerDay = nextPx;
    // Crossing a level keeps the relative vertical anchor instead of jumping to the top.
    if (prevLevel !== nextLevel) this.camera.scrollY = nextScrollY;
    this.queueRender();
  }

  pan(dx, dy) {
    if (!this.camera) return;
    this.cancelFly();
    this.camera.day = clamp(this.camera.day - dx / this.camera.pxPerDay, MIN_DAY, MAX_DAY);
    this.camera.scrollY = Math.max(0, this.camera.scrollY - dy);
    this.queueRender();
  }

  point(event) {
    const bounds = this.viewport.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  wheel(event) {
    if (!this.camera) return;
    event.preventDefault();
    const modeScale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.viewport.clientHeight : 1;
    const dx = event.deltaX * modeScale;
    const dy = event.deltaY * modeScale;
    if (event.shiftKey || (Math.abs(dx) > Math.abs(dy) * 1.2 && !event.ctrlKey)) {
      this.pan(-(dx || dy), 0);
      return;
    }
    this.zoomImmediate(this.camera.pxPerDay * Math.exp(-clamp(dy, -160, 160) * 0.0035), this.point(event));
  }

  pointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const point = this.point(event);
    this.pointers.set(event.pointerId, point);
    this.viewport.setPointerCapture(event.pointerId);
    if (this.pointers.size === 1) {
      this.origin = point;
      this.dragged = false;
      this.pressed = event.target.closest('button')?.dataset || null;
    } else {
      this.dragged = true;
      this.pressed = null;
    }
    this.viewport.focus({ preventScroll: true });
  }

  pointerMove(event) {
    if (!this.pointers.has(event.pointerId) || !this.camera) return;
    const previous = this.pointers.get(event.pointerId);
    const before = [...this.pointers.values()];
    const current = this.point(event);
    this.pointers.set(event.pointerId, current);

    if (this.pointers.size >= 2) {
      const after = [...this.pointers.values()];
      const distance = (pts) => Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const center = (pts) => ({ x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 });
      const from = center(before);
      const to = center(after);
      const ratio = distance(after) / Math.max(8, distance(before));
      this.zoomImmediate(this.camera.pxPerDay * ratio, from);
      this.pan(to.x - from.x, to.y - from.y);
      this.dragged = true;
    } else if (this.dragged || Math.hypot(current.x - this.origin.x, current.y - this.origin.y) > 6) {
      this.pan(current.x - previous.x, current.y - previous.y);
      this.dragged = true;
    }
    if (this.dragged) this.viewport.classList.add('is-panning');
  }

  pointerUp(event, cancelled = false) {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.delete(event.pointerId);
    if (this.viewport.hasPointerCapture(event.pointerId)) {
      this.viewport.releasePointerCapture(event.pointerId);
    }
    if (!this.pointers.size) {
      this.viewport.classList.remove('is-panning');
      if (!cancelled && !this.dragged && this.pressed) this.activate(this.pressed);
      this.pressed = null;
    } else {
      this.dragged = true;
      this.pressed = null;
    }
  }

  activate(data) {
    if (!data) return;
    if (data.entryId) {
      const entry = this.entries.find((item) => item.id === data.entryId);
      if (entry) this.onOpenEntry(entry);
    } else if (data.heatStart && data.heatEnd) {
      const start = Number(data.heatStart);
      const end = Number(data.heatEnd);
      const targetPx = Number(data.targetPx) || LEVEL_PRESET_PX.week;
      this.flyTo({ day: (start + end) / 2, pxPerDay: targetPx, scrollY: 0 });
    } else if (data.group) {
      this.focusGroup(data.group);
    } else if (data.date) {
      if (this.currentLevel() === 'week') {
        this.onSelectDate(data.date);
      } else {
        this.focusDate(data.date, LEVEL_PRESET_PX.week);
      }
    }
  }

  keyDown(event) {
    const moves = {
      ArrowLeft: [110, 0],
      ArrowRight: [-110, 0],
      ArrowUp: [0, 80],
      ArrowDown: [0, -80],
    };
    if (moves[event.key]) {
      event.preventDefault();
      this.pan(...moves[event.key]);
    } else if (['+', '=', '-', '0', 'Home'].includes(event.key)) {
      event.preventDefault();
      if (event.key === '0' || event.key === 'Home') this.goToday();
      else this.zoomBy(event.key === '-' ? 1 / 1.5 : 1.5);
    }
  }

  queueRender() {
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.render();
      });
    }
  }

  buildTicks(first, last, pxPerDay, level) {
    const ticks = [];
    const todayStr = dateKey();

    if (level === 'week') {
      const step = pxPerDay < 105 ? 1 : 1;
      for (let d = Math.floor(first); d <= Math.ceil(last) && ticks.length < 180; d += step) {
        const date = dateFromDay(d);
        const [, month, day] = date.split('-').map(Number);
        const wd = weekdays[new Date(d * 86_400_000).getUTCDay()];
        ticks.push({
          day: d,
          date,
          label: `${month}/${day} 周${wd}`,
          isMajor: day === 1,
          isToday: date === todayStr,
        });
      }
      return ticks;
    }

    if (level === 'month') {
      const seenDays = new Set();
      // Always include 1st of each month
      const firstDate = new Date(Math.floor(first) * 86_400_000);
      let ymIndex = firstDate.getUTCFullYear() * 12 + firstDate.getUTCMonth();
      for (let c = 0; c < 48; c++, ymIndex++) {
        const year = Math.floor(ymIndex / 12);
        if (year < 1 || year > 9999) continue;
        const month = (ymIndex % 12) + 1;
        const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
        const d = dayNumber(date);
        if (d > last + 2) break;
        if (d >= first - 2) {
          seenDays.add(d);
          ticks.push({
            day: d,
            date,
            label: month === 1 ? `${year}年1月` : `${month}月`,
            isMajor: true,
            isYearStart: month === 1,
            isToday: date === todayStr,
          });
        }
      }
      // Every Monday
      for (let d = dayNumber(startOfWeek(dateFromDay(first))); d <= last && ticks.length < 220; d += 7) {
        let clashes = false;
        for (const majorDay of seenDays) {
          if (Math.abs(d - majorDay) * pxPerDay < 44) {
            clashes = true;
            break;
          }
        }
        if (clashes) continue;
        const date = dateFromDay(d);
        const [, month, day] = date.split('-').map(Number);
        ticks.push({
          day: d,
          date,
          label: `${month}/${day}`,
          isMajor: false,
          isToday: date === todayStr,
        });
      }
      return ticks.sort((a, b) => a.day - b.day);
    }

    // Quarter & Year views: monthly or bi-monthly / quarterly ticks with New Year bolded
    const minPxBetweenTicks = 48;
    const monthStep = level === 'quarter'
      ? 1
      : [1, 2, 3, 6, 12].find((step) => step * 30.4 * pxPerDay >= minPxBetweenTicks) || 12;

    const firstDate = new Date(Math.floor(first) * 86_400_000);
    let ymIndex = firstDate.getUTCFullYear() * 12 + firstDate.getUTCMonth();
    ymIndex -= ((ymIndex % monthStep) + monthStep) % monthStep;

    for (let count = 0; count < 240; count++, ymIndex += monthStep) {
      const year = Math.floor(ymIndex / 12);
      if (year < 1) continue;
      if (year > 9999) break;
      const month = (ymIndex % 12) + 1;
      const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-01`;
      const d = dayNumber(date);
      if (d > last + 5) break;
      if (d < first - 32) continue;
      const isYearStart = month === 1;
      ticks.push({
        day: d,
        date,
        label: isYearStart ? `${year}年` : `${month}月`,
        subLabel: isYearStart && level === 'quarter' ? '1月' : '',
        isMajor: isYearStart || level === 'quarter',
        isYearStart,
        isToday: false,
      });
    }
    return ticks;
  }

  render() {
    if (!this.camera) return;
    const pxPerDay = clamp(this.camera.pxPerDay, MIN_PX_PER_DAY, MAX_PX_PER_DAY);
    this.camera.pxPerDay = pxPerDay;
    const level = getZoomLevel(pxPerDay);
    const size = this.geometry(level);
    if (size.contentWidth <= 0 || size.contentHeight <= 0) return;

    const today = dateKey();
    this.layout = this.getLayout(pxPerDay, level, today);

    if (level !== this.lastReportedLevel) {
      this.lastReportedLevel = level;
      this.onLevelChange(level, pxPerDay);
    }

    const maxScrollY = Math.max(0, this.layout.height - size.contentHeight + 24);
    this.camera.scrollY = clamp(this.camera.scrollY, 0, maxScrollY);
    const verticalCenterOffset = this.layout.height < size.contentHeight * 0.85
      ? Math.max(8, (size.contentHeight - this.layout.height) * 0.25)
      : 8;

    const x = (day) => size.left + size.contentWidth / 2 + (day - this.camera.day) * pxPerDay;
    const y = (worldY) => size.top + verticalCenterOffset + worldY - this.camera.scrollY;

    const first = Math.max(MIN_DAY, this.camera.day - size.contentWidth / (2 * pxPerDay));
    const last = Math.min(MAX_DAY, this.camera.day + size.contentWidth / (2 * pxPerDay));

    this.viewport.style.setProperty('--map-axis-width', `${size.left}px`);
    this.viewport.style.setProperty('--map-top-offset', `${size.topSafe}px`);
    this.viewport.style.setProperty('--map-content-top', `${size.top}px`);
    this.viewport.style.setProperty('--map-bottom-offset', `${size.bottom}px`);
    this.viewport.dataset.level = level;
    this.viewport.dataset.pxPerDay = pxPerDay.toFixed(2);
    this.viewport.dataset.scale = (pxPerDay / DAY_WIDTH).toFixed(4);

    for (const layer of [this.background, this.connectors]) {
      layer.setAttribute('viewBox', `0 0 ${size.width} ${size.height}`);
      layer.setAttribute('width', size.width);
      layer.setAttribute('height', size.height);
    }

    const bgFrag = document.createDocumentFragment();
    const labelFrag = document.createDocumentFragment();

    // Swimlane bands (Week & Month views)
    for (const group of this.layout.groups) {
      const top = y(group.y);
      const height = group.height;
      if (top + height < size.top || top > size.height - size.bottom) continue;
      bgFrag.append(svg('rect', {
        x: size.left + 6,
        y: top,
        width: Math.max(0, size.contentWidth - 12),
        height,
        rx: 18,
        class: 'map-band',
      }));
      const topicBtn = element('button', 'map-topic-button', group.category);
      topicBtn.type = 'button';
      topicBtn.dataset.category = group.category;
      topicBtn.dataset.group = group.category;
      topicBtn.setAttribute('aria-label', `聚焦${group.category}泳道`);
      topicBtn.style.top = `${clamp(top + 8, size.top + 6, size.height - size.bottom - 38)}px`;
      labelFrag.append(topicBtn);
    }

    // Time ruler & vertical grid lines
    const axisFrag = document.createDocumentFragment();
    for (const tick of this.buildTicks(first, last, pxPerDay, level)) {
      const left = x(tick.day);
      if (left < size.left - 30 || left > size.width + 30) continue;
      if (left >= size.left) {
        bgFrag.append(svg('line', {
          x1: left,
          x2: left,
          y1: size.top,
          y2: size.height - size.dockReserve,
          class: tick.isYearStart ? 'map-grid-line is-year' : tick.isMajor ? 'map-grid-line is-major' : 'map-grid-line',
        }));
      }
      const tickBtn = element(
        'button',
        `map-date-tick${tick.isYearStart ? ' is-year' : ''}${tick.isMajor ? ' is-major' : ''}${tick.isToday ? ' is-today' : ''}`,
        tick.subLabel ? `${tick.label} ${tick.subLabel}` : tick.label,
      );
      tickBtn.type = 'button';
      tickBtn.dataset.date = tick.date;
      tickBtn.style.left = `${left}px`;
      tickBtn.setAttribute('aria-label', `定位到 ${tick.date}`);
      axisFrag.append(tickBtn);
    }

    // Today highlight line & pill
    const todayX = x(dayNumber(today) + 0.5);
    if (todayX >= size.left && todayX <= size.width) {
      bgFrag.append(svg('line', {
        x1: todayX,
        x2: todayX,
        y1: size.top - 6,
        y2: size.height - size.dockReserve,
        class: 'map-today-line',
      }));
      if (level !== 'week') {
        const badge = element('span', 'map-today-flag', '今天');
        badge.style.left = `${todayX}px`;
        axisFrag.append(badge);
      }
    }

    // Month-view milestone preparation light bands
    for (const band of this.layout.prepBands || []) {
      const x1 = x(band.startDay);
      const x2 = x(band.endDay);
      const bandY = y(band.y);
      if (x2 < size.left || x1 > size.width) continue;
      bgFrag.append(svg('rect', {
        x: Math.max(size.left, x1),
        y: bandY,
        width: Math.max(8, Math.min(size.width, x2) - Math.max(size.left, x1)),
        height: 6,
        rx: 3,
        class: `map-prep-band color-${band.color || 'purple'}`,
      }));
    }

    // Quarter-view milestone vertical stems & timeline prep bands
    const connectorFrag = document.createDocumentFragment();
    if (level === 'quarter' && this.layout.anchors.length) {
      const baseLineScreenY = y(this.layout.baselineY);
      bgFrag.append(svg('line', {
        x1: size.left,
        x2: size.width,
        y1: baseLineScreenY,
        y2: baseLineScreenY,
        class: 'map-quarter-baseline',
      }));
      for (const anchor of this.layout.anchors) {
        const anchorX = x(anchor.anchorDay);
        const x1 = x(anchor.prepStartDay);
        const x2 = x(anchor.prepEndDay);
        const tagBottom = y(anchor.tagBottomY);
        if (x2 >= 0 && x1 <= size.width) {
          bgFrag.append(svg('rect', {
            x: Math.max(0, x1),
            y: baseLineScreenY - 4,
            width: Math.max(8, Math.min(size.width, x2) - Math.max(0, x1)),
            height: 8,
            rx: 4,
            class: `map-prep-band color-${anchor.color || 'purple'}`,
          }));
        }
        if (anchorX >= -10 && anchorX <= size.width + 10) {
          connectorFrag.append(svg('line', {
            x1: anchorX,
            x2: anchorX,
            y1: tagBottom,
            y2: baseLineScreenY,
            class: `map-anchor-stem color-${anchor.color || 'purple'}`,
          }));
          connectorFrag.append(svg('circle', {
            cx: anchorX,
            cy: baseLineScreenY,
            r: 4.5,
            class: `map-anchor-dot color-${anchor.color || 'purple'}`,
          }));
        }
      }
    }

    this.background.replaceChildren(bgFrag);
    this.labels.replaceChildren(labelFrag);
    this.labels.hidden = size.left === 0;
    this.axis.replaceChildren(axisFrag);

    // Render semantic nodes (Week cards, Month capsules/cards, Quarter compact tags, Year pure horizontal bars)
    const visible = new Set();
    const positions = new Map();

    for (const node of this.layout.nodes) {
      const left = x(node.day);
      const top = y(node.y);
      const width = node.width;
      const visualExtent = node.occupiedWidthPx || width;
      const height = node.height;
      positions.set(node.entry.id, { left, top, width, height });

      if (left + visualExtent < size.left - 40 || left > size.width + 40 || top + height < size.top - 30 || top > size.height) {
        continue;
      }

      visible.add(node.entry.id);
      let btn = this.buttons.get(node.entry.id);
      if (!btn || btn.dataset.mode !== node.displayMode) {
        btn?.remove();
        btn = this.createNodeButton(node);
        this.buttons.set(node.entry.id, btn);
        this.nodeLayer.append(btn);
      }
      this.updateNodeButton(btn, node, { left, top, width, height, pxPerDay, today });
    }

    for (const [id, btn] of this.buttons) {
      if (!visible.has(id)) {
        btn.remove();
        this.buttons.delete(id);
      }
    }

    // Parent-child curved connectors in Week & Month swimlanes
    for (const link of this.layout.links) {
      const from = positions.get(link.from);
      const to = positions.get(link.to);
      if (!from || !to) continue;
      if (Math.max(from.left + from.width, to.left + to.width) < size.left || Math.min(from.left, to.left) > size.width) continue;
      const x1 = from.left + Math.min(from.width / 2, 42);
      const y1 = from.top + from.height;
      const x2 = to.left + Math.min(to.width / 2, 42);
      const y2 = to.top;
      const mid = (y1 + y2) / 2;
      connectorFrag.append(svg('path', {
        d: `M${x1} ${y1} C${x1} ${mid} ${x2} ${mid} ${x2} ${y2}`,
        class: 'map-link',
      }));
    }
    this.connectors.replaceChildren(connectorFrag);

    // Bottom daily routine density heatbars (Quarter & Year views)
    if (level === 'quarter' || level === 'year') {
      this.heatStrip.hidden = false;
      const heatFrag = document.createDocumentFragment();
      const caption = element('span', 'map-heat-caption', level === 'quarter' ? '每两周安排' : '每月安排');
      heatFrag.append(caption);
      for (const bar of this.layout.heatbars) {
        const left = x(bar.start);
        const right = x(bar.end);
        const w = Math.max(12, right - left - 3);
        if (left + w < 0 || left > size.width) continue;
        const cell = element('button', 'map-heat-cell');
        cell.type = 'button';
        cell.dataset.heatStart = String(bar.start);
        cell.dataset.heatEnd = String(bar.end);
        cell.dataset.targetPx = String(bar.targetPxPerDay);
        cell.style.left = `${left + 1.5}px`;
        cell.style.width = `${w}px`;
        cell.style.setProperty('--heat-intensity', bar.intensity.toFixed(2));
        cell.title = `${bar.label} ${bar.count} 项日常（点击放大查看）`;
        cell.setAttribute('aria-label', `${bar.label}，共 ${bar.count} 项日常安排，点击放大`);
        const fill = element('span', 'map-heat-fill');
        const countTag = w >= 32 ? element('span', 'map-heat-count', `${bar.count}`) : null;
        cell.append(fill);
        if (countTag) cell.append(countTag);
        heatFrag.append(cell);
      }
      this.heatStrip.replaceChildren(heatFrag);
    } else {
      this.heatStrip.hidden = true;
      this.heatStrip.replaceChildren();
    }

    // Empty hint when there are no milestones in macro/year view or no entries at all
    if (!this.entries.length) {
      this.emptyHint.textContent = '暂无安排';
      this.emptyHint.hidden = false;
    } else if ((level === 'year' || level === 'quarter') && !this.layout.nodes.length) {
      this.emptyHint.textContent = '暂无考试或比赛';
      this.emptyHint.hidden = false;
    } else {
      this.emptyHint.hidden = true;
    }

    const zoomInBtn = this.panel.querySelector('#map-zoom-in');
    const zoomOutBtn = this.panel.querySelector('#map-zoom-out');
    if (zoomInBtn) zoomInBtn.disabled = pxPerDay >= MAX_PX_PER_DAY * 0.99;
    if (zoomOutBtn) zoomOutBtn.disabled = pxPerDay <= MIN_PX_PER_DAY * 1.01;
  }

  createNodeButton(node) {
    const btn = element('button', 'map-node');
    btn.type = 'button';
    btn.dataset.entryId = node.entry.id;
    btn.dataset.mode = node.displayMode;

    if (node.displayMode === 'year-bar') {
      const track = element('span', 'year-bar-fill');
      const inlineLabel = element('span', 'year-bar-inline-label');
      const dot = element('span', 'year-bar-dot');
      dot.setAttribute('aria-hidden', 'true');
      track.append(inlineLabel, dot);
      const sideLabel = element('span', 'year-bar-side-label');
      btn.append(track, sideLabel);
      return btn;
    }

    if (node.displayMode === 'quarter-tag') {
      const dot = element('span', 'quarter-tag-dot');
      dot.innerHTML = VECTOR_ICONS.milestone;
      btn.append(
        dot,
        element('span', 'quarter-tag-title'),
        element('span', 'quarter-tag-meta'),
      );
      return btn;
    }

    if (node.displayMode === 'capsule') {
      btn.append(
        element('span', 'capsule-dot'),
        element('span', 'capsule-title'),
        element('span', 'map-owner-badge'),
      );
      return btn;
    }

    // Full card / Milestone card
    const topRow = element('span', 'map-card-head');
    topRow.append(
      element('span', 'map-node-icon'),
      element('span', 'map-node-title'),
      element('span', 'map-owner-badge'),
      element('span', 'map-countdown-pill'),
    );
    const metaRow = element('span', 'map-node-time');
    const duration = element('span', 'map-duration');
    duration.setAttribute('aria-hidden', 'true');
    btn.append(topRow, metaRow, duration);
    return btn;
  }

  updateNodeButton(btn, node, { left, top, width, height, pxPerDay, today }) {
    const { entry } = node;
    const isHighlighted = this.highlightId === entry.id;
    const foreign = isForeign(entry);
    btn.dataset.color = entry.color || 'purple';
    btn.dataset.category = entry.category;
    const nextClass = [
      'map-node',
      `mode-${node.displayMode}`,
      entry.kind,
      node.isMilestone ? 'is-milestone' : '',
      entry.done ? 'is-done' : '',
      node.parentId ? 'is-linked' : '',
      foreign ? 'is-foreign' : '',
      isHighlighted ? 'is-highlighted' : '',
    ].filter(Boolean).join(' ');
    if (btn.className !== nextClass) btn.className = nextClass;

    btn.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    btn.style.height = `${height}px`;

    const kindLabel = node.isMilestone
      ? '考试或比赛'
      : ({ event: '日程', task: entry.done ? '已完成待办' : '待办', notice: '仅知晓' }[entry.kind] || '日程');
    const ownerNote = foreign && entry.ownerName ? `，${entry.ownerName}` : '';
    const title = mapEntryTitle(entry);
    const aria = `${title}，${kindLabel}，${entry.date}${ownerNote}`;
    if (btn.getAttribute('aria-label') !== aria) btn.setAttribute('aria-label', aria);
    const titleTip = foreign && entry.ownerName
      ? `${title} (${entry.date} · ${entry.ownerName})`
      : `${title} (${entry.date})`;
    if (btn.title !== titleTip) btn.title = titleTip;

    const ownerBadge = btn.querySelector('.map-owner-badge');
    if (ownerBadge) {
      if (foreign) {
        const initial = entry.ownerAvatar || (entry.ownerName ? entry.ownerName.slice(0, 1) : '友');
        setText(ownerBadge, initial);
        ownerBadge.hidden = false;
      } else {
        ownerBadge.hidden = true;
      }
    }

    if (node.displayMode === 'year-bar') {
      btn.style.width = `${width}px`;
      const inline = btn.querySelector('.year-bar-inline-label');
      const side = btn.querySelector('.year-bar-side-label');
      const text = `${title} ${node.shortDate}`;
      if (node.labelPlacement === 'inside') {
        setText(inline, text);
        inline.hidden = false;
        setText(side, '');
        side.hidden = true;
      } else {
        setText(inline, '');
        inline.hidden = true;
        setText(side, text);
        side.hidden = false;
      }
      return;
    }

    btn.style.width = `${width}px`;

    if (node.displayMode === 'quarter-tag') {
      setText(btn.querySelector('.quarter-tag-title'), title);
      setText(btn.querySelector('.quarter-tag-meta'), `${node.shortDate} ${node.countdown.shortLabel}`);
      return;
    }

    if (node.displayMode === 'capsule') {
      setText(btn.querySelector('.capsule-title'), title);
      return;
    }

    // Week / Month milestone-card or full card
    const icon = btn.querySelector('.map-node-icon');
    const nextIconKey = node.isMilestone
      ? 'milestone'
      : entry.kind === 'notice'
        ? 'notice'
        : entry.kind === 'task'
          ? (entry.done ? 'taskDone' : 'taskTodo')
          : 'event';
    if (icon.dataset.iconKey !== nextIconKey) {
      icon.dataset.iconKey = nextIconKey;
      icon.innerHTML = VECTOR_ICONS[nextIconKey];
    }
    setText(btn.querySelector('.map-node-title'), title);

    const pill = btn.querySelector('.map-countdown-pill');
    if (node.isMilestone) {
      const cd = node.countdown || countdownInfo(entry.date, today);
      setText(pill, cd.shortLabel);
      pill.dataset.state = cd.state;
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }

    const timeEl = btn.querySelector('.map-node-time');
    if (node.displayMode === 'milestone-card' && pxPerDay < 85) {
      const subDone = (entry.subtasks || []).filter((s) => s.done).length;
      const subTotal = (entry.subtasks || []).length;
      setText(
        timeEl,
        subTotal
          ? `${shortDateLabel(entry.date)} 清单 ${subDone}/${subTotal}`
          : `${shortDateLabel(entry.date)}${entry.prepDays ? ` 提前${entry.prepDays}天` : ''}`,
      );
    } else {
      const subDone = (entry.subtasks || []).filter((s) => s.done).length;
      const subTotal = (entry.subtasks || []).length;
      const baseTime = timeLabel(entry);
      setText(timeEl, subTotal ? `${baseTime} 清单 ${subDone}/${subTotal}` : baseTime);
    }

    const dur = btn.querySelector('.map-duration');
    dur.style.width = `${Math.min(width, Math.max(6, (node.end - node.day) * pxPerDay))}px`;
  }
}
