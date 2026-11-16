export interface CastleSiegeConfig {
  enabled: boolean;
  CastleSiegeCycleStartYear: number;
  CastleSiegeCycleStartMonth: number;
  CastleSiegeCycleStartDay: number;
  CastleSiegeSpecificState: number;
  CastleSiegeStateStartYear: number;
  CastleSiegeStateStartMonth: number;
  CastleSiegeStateStartDay: number;
  CastleSiegeStateStartHour: number;
  CastleSiegeStateStartMinute: number;
  siegeDurationMinutes: number;
  defaultDayOfWeek: number; // 0 = Sunday .. 6 = Saturday when Event.dat uses all =0 auto-schedule
  defaultStartHour: number;
  defaultStartMinute: number;
}

export interface CastleSiegeScheduleSummary {
  enabled: boolean;
  stateCode: number;
  stateLabel: string;
  isLive: boolean;
  nextBattleAt: string | null;
  battleEndAt: string | null;
  countdownMs: number;
  formattedCountdown: string;
  formattedSchedule: string;
  source: 'disabled' | 'specific-state' | 'cycle-start' | 'weekly-auto';
}

export const CASTLE_SIEGE_STATE_LABELS: Record<number, string> = {
  0: 'Idle / Pre-Cycle',
  1: 'Registration Period',
  2: 'Idle (Post-Reg)',
  3: 'Mark of Lord Reg',
  4: 'Notification Phase',
  5: 'Siege Preparation',
  6: 'War Ready',
  7: 'Siege Battle Live',
  8: 'Siege End / Peace',
  9: 'Cycle Complete',
};

export const CASTLE_SIEGE_DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export const CASTLE_SIEGE_EVENT_DAT_KEYS = [
  'CastleSiegeCycleStartYear',
  'CastleSiegeCycleStartMonth',
  'CastleSiegeCycleStartDay',
  'CastleSiegeSpecificState',
  'CastleSiegeStateStartYear',
  'CastleSiegeStateStartMonth',
  'CastleSiegeStateStartDay',
  'CastleSiegeStateStartHour',
  'CastleSiegeStateStartMinute',
] as const;

export type CastleSiegeEventDatKey = (typeof CASTLE_SIEGE_EVENT_DAT_KEYS)[number];

export function createDefaultCastleSiegeConfig(
  overrides: Partial<CastleSiegeConfig> = {}
): CastleSiegeConfig {
  return {
    enabled: true,
    CastleSiegeCycleStartYear: 0,
    CastleSiegeCycleStartMonth: 0,
    CastleSiegeCycleStartDay: 0,
    CastleSiegeSpecificState: 0,
    CastleSiegeStateStartYear: 0,
    CastleSiegeStateStartMonth: 0,
    CastleSiegeStateStartDay: 0,
    CastleSiegeStateStartHour: 0,
    CastleSiegeStateStartMinute: 0,
    siegeDurationMinutes: 120,
    defaultDayOfWeek: 0,
    defaultStartHour: 20,
    defaultStartMinute: 0,
    ...overrides,
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : parseInt(String(val ?? ''), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(n)));
}

export function normalizeCastleSiegeConfig(
  raw?: Partial<CastleSiegeConfig> | null
): CastleSiegeConfig {
  const base = createDefaultCastleSiegeConfig();
  if (!raw || typeof raw !== 'object') return base;
  return {
    enabled: raw.enabled !== false,
    CastleSiegeCycleStartYear: clampInt(raw.CastleSiegeCycleStartYear, 0, 2999, 0),
    CastleSiegeCycleStartMonth: clampInt(raw.CastleSiegeCycleStartMonth, 0, 12, 0),
    CastleSiegeCycleStartDay: clampInt(raw.CastleSiegeCycleStartDay, 0, 31, 0),
    CastleSiegeSpecificState: clampInt(raw.CastleSiegeSpecificState, 0, 9, 0),
    CastleSiegeStateStartYear: clampInt(raw.CastleSiegeStateStartYear, 0, 2999, 0),
    CastleSiegeStateStartMonth: clampInt(raw.CastleSiegeStateStartMonth, 0, 12, 0),
    CastleSiegeStateStartDay: clampInt(raw.CastleSiegeStateStartDay, 0, 31, 0),
    CastleSiegeStateStartHour: clampInt(raw.CastleSiegeStateStartHour, 0, 23, 0),
    CastleSiegeStateStartMinute: clampInt(raw.CastleSiegeStateStartMinute, 0, 59, 0),
    siegeDurationMinutes: clampInt(raw.siegeDurationMinutes, 15, 360, base.siegeDurationMinutes),
    defaultDayOfWeek: clampInt(raw.defaultDayOfWeek, 0, 6, base.defaultDayOfWeek),
    defaultStartHour: clampInt(raw.defaultStartHour, 0, 23, base.defaultStartHour),
    defaultStartMinute: clampInt(raw.defaultStartMinute, 0, 59, base.defaultStartMinute),
  };
}

export function parseCastleSiegeEventDat(
  rawText: string,
  baseConfig?: Partial<CastleSiegeConfig> | null
): CastleSiegeConfig {
  const next = normalizeCastleSiegeConfig(baseConfig);
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const withoutComment = rawLine.replace(/\/\/.*$/, '').replace(/[;#].*$/, '').trim();
    if (!withoutComment) continue;
    const eqIdx = withoutComment.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = withoutComment.slice(0, eqIdx).trim();
    const rawVal = withoutComment.slice(eqIdx + 1).trim();
    const numVal = parseInt(rawVal, 10);
    if (!Number.isFinite(numVal)) continue;

    switch (key) {
      case 'CastleSiegeCycleStartYear':
        next.CastleSiegeCycleStartYear = clampInt(numVal, 0, 2999, next.CastleSiegeCycleStartYear);
        break;
      case 'CastleSiegeCycleStartMonth':
        next.CastleSiegeCycleStartMonth = clampInt(numVal, 0, 12, next.CastleSiegeCycleStartMonth);
        break;
      case 'CastleSiegeCycleStartDay':
        next.CastleSiegeCycleStartDay = clampInt(numVal, 0, 31, next.CastleSiegeCycleStartDay);
        break;
      case 'CastleSiegeSpecificState':
        next.CastleSiegeSpecificState = clampInt(numVal, 0, 9, next.CastleSiegeSpecificState);
        break;
      case 'CastleSiegeStateStartYear':
        next.CastleSiegeStateStartYear = clampInt(numVal, 0, 2999, next.CastleSiegeStateStartYear);
        break;
      case 'CastleSiegeStateStartMonth':
        next.CastleSiegeStateStartMonth = clampInt(numVal, 0, 12, next.CastleSiegeStateStartMonth);
        break;
      case 'CastleSiegeStateStartDay':
        next.CastleSiegeStateStartDay = clampInt(numVal, 0, 31, next.CastleSiegeStateStartDay);
        break;
      case 'CastleSiegeStateStartHour':
        next.CastleSiegeStateStartHour = clampInt(numVal, 0, 23, next.CastleSiegeStateStartHour);
        break;
      case 'CastleSiegeStateStartMinute':
        next.CastleSiegeStateStartMinute = clampInt(numVal, 0, 59, next.CastleSiegeStateStartMinute);
        break;
    }
  }

  return normalizeCastleSiegeConfig(next);
}

export function serializeCastleSiegeEventDat(rawConfig?: Partial<CastleSiegeConfig> | null): string {
  const cfg = normalizeCastleSiegeConfig(rawConfig);
  return [
    `CastleSiegeCycleStartYear =${cfg.CastleSiegeCycleStartYear}`,
    `CastleSiegeCycleStartMonth =${cfg.CastleSiegeCycleStartMonth}`,
    `CastleSiegeCycleStartDay =${cfg.CastleSiegeCycleStartDay}`,
    `CastleSiegeSpecificState =${cfg.CastleSiegeSpecificState}`,
    `CastleSiegeStateStartYear =${cfg.CastleSiegeStateStartYear}`,
    `CastleSiegeStateStartMonth =${cfg.CastleSiegeStateStartMonth}`,
    `CastleSiegeStateStartDay =${cfg.CastleSiegeStateStartDay}`,
    `CastleSiegeStateStartHour =${cfg.CastleSiegeStateStartHour}`,
    `CastleSiegeStateStartMinute =${cfg.CastleSiegeStateStartMinute}`,
  ].join('\n');
}

function pad2(n: number): string {
  return String(Math.max(0, Math.trunc(n))).padStart(2, '0');
}

export function formatCastleSiegeCountdown(ms: number): string {
  const safeMs = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(safeMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) {
    return `${days}d ${pad2(hours)}h ${pad2(mins)}m ${pad2(secs)}s`;
  }
  return `${pad2(hours)}:${pad2(mins)}:${pad2(secs)}`;
}

function formatScheduleTimestamp(ms: number): string {
  const d = new Date(ms);
  const dayName = CASTLE_SIEGE_DAY_NAMES[d.getDay()].slice(0, 3);
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `${dayName} ${d.getFullYear()}-${month}-${day} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function computeCastleSiegeSchedule(
  rawConfig?: Partial<CastleSiegeConfig> | null,
  nowMs: number = Date.now()
): CastleSiegeScheduleSummary {
  const cfg = normalizeCastleSiegeConfig(rawConfig);
  if (!cfg.enabled) {
    return {
      enabled: false,
      stateCode: 0,
      stateLabel: 'Disabled',
      isLive: false,
      nextBattleAt: null,
      battleEndAt: null,
      countdownMs: 0,
      formattedCountdown: 'Disabled',
      formattedSchedule: 'Castle Siege disabled on this realm',
      source: 'disabled',
    };
  }

  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const durationMs = cfg.siegeDurationMinutes * 60 * 1000;

  const hasCycleDate =
    cfg.CastleSiegeCycleStartYear > 0 &&
    cfg.CastleSiegeCycleStartMonth > 0 &&
    cfg.CastleSiegeCycleStartDay > 0;

  const hasStateDate =
    cfg.CastleSiegeStateStartYear > 0 &&
    cfg.CastleSiegeStateStartMonth > 0 &&
    cfg.CastleSiegeStateStartDay > 0;

  // 1) Explicit SpecificState=7 battle start timestamp from Event.dat
  if (cfg.CastleSiegeSpecificState === 7 && hasStateDate) {
    let startMs = new Date(
      cfg.CastleSiegeStateStartYear,
      cfg.CastleSiegeStateStartMonth - 1,
      cfg.CastleSiegeStateStartDay,
      cfg.CastleSiegeStateStartHour,
      cfg.CastleSiegeStateStartMinute,
      0,
      0
    ).getTime();

    if (nowMs >= startMs + durationMs) {
      const weeksPassed = Math.floor((nowMs - startMs) / weekMs);
      startMs += weeksPassed * weekMs;
      if (nowMs >= startMs + durationMs) {
        startMs += weekMs;
      }
    }

    const endMs = startMs + durationMs;
    const isLive = nowMs >= startMs && nowMs < endMs;
    const countdownMs = isLive ? endMs - nowMs : Math.max(0, startMs - nowMs);
    return {
      enabled: true,
      stateCode: 7,
      stateLabel: isLive ? 'Siege Battle Live' : 'Siege State 7 Scheduled',
      isLive,
      nextBattleAt: new Date(startMs).toISOString(),
      battleEndAt: new Date(endMs).toISOString(),
      countdownMs,
      formattedCountdown: isLive
        ? `LIVE (${formatCastleSiegeCountdown(countdownMs)} left)`
        : formatCastleSiegeCountdown(countdownMs),
      formattedSchedule: formatScheduleTimestamp(startMs),
      source: 'specific-state',
    };
  }

  // 2) Cycle start date configured in Event.dat (7-day MU siege cycle -> Battle at Day +6)
  if (hasCycleDate) {
    const startHour =
      cfg.CastleSiegeSpecificState > 0 ||
      cfg.CastleSiegeStateStartHour > 0 ||
      cfg.CastleSiegeStateStartMinute > 0
        ? cfg.CastleSiegeStateStartHour
        : cfg.defaultStartHour;
    const startMinute =
      cfg.CastleSiegeSpecificState > 0 ||
      cfg.CastleSiegeStateStartHour > 0 ||
      cfg.CastleSiegeStateStartMinute > 0
        ? cfg.CastleSiegeStateStartMinute
        : cfg.defaultStartMinute;

    const cycleBaseMs = new Date(
      cfg.CastleSiegeCycleStartYear,
      cfg.CastleSiegeCycleStartMonth - 1,
      cfg.CastleSiegeCycleStartDay,
      0,
      0,
      0,
      0
    ).getTime();

    let battleStartMs =
      cycleBaseMs + 6 * 24 * 60 * 60 * 1000 + (startHour * 60 + startMinute) * 60 * 1000;

    if (nowMs >= battleStartMs + durationMs) {
      const weeksPassed = Math.floor((nowMs - battleStartMs) / weekMs);
      battleStartMs += weeksPassed * weekMs;
      if (nowMs >= battleStartMs + durationMs) {
        battleStartMs += weekMs;
      }
    }

    const battleEndMs = battleStartMs + durationMs;
    const isLive = nowMs >= battleStartMs && nowMs < battleEndMs;
    const countdownMs = isLive ? battleEndMs - nowMs : Math.max(0, battleStartMs - nowMs);

    const stateOverrideActive =
      cfg.CastleSiegeSpecificState > 0 &&
      (!hasStateDate ||
        nowMs >=
          new Date(
            cfg.CastleSiegeStateStartYear,
            cfg.CastleSiegeStateStartMonth - 1,
            cfg.CastleSiegeStateStartDay,
            cfg.CastleSiegeStateStartHour,
            cfg.CastleSiegeStateStartMinute,
            0,
            0
          ).getTime());

    const autoStateCode = isLive
      ? 7
      : countdownMs <= 60 * 60 * 1000
      ? 6
      : countdownMs <= 24 * 60 * 60 * 1000
      ? 5
      : countdownMs <= 3 * 24 * 60 * 60 * 1000
      ? 3
      : 1;

    const stateCode = isLive
      ? 7
      : stateOverrideActive
      ? cfg.CastleSiegeSpecificState
      : autoStateCode;

    return {
      enabled: true,
      stateCode,
      stateLabel: CASTLE_SIEGE_STATE_LABELS[stateCode] ?? 'Registration Period',
      isLive,
      nextBattleAt: new Date(battleStartMs).toISOString(),
      battleEndAt: new Date(battleEndMs).toISOString(),
      countdownMs,
      formattedCountdown: isLive
        ? `LIVE (${formatCastleSiegeCountdown(countdownMs)} left)`
        : formatCastleSiegeCountdown(countdownMs),
      formattedSchedule: formatScheduleTimestamp(battleStartMs),
      source: 'cycle-start',
    };
  }

  // 3) Weekly automatic cycle when all 9 Event.dat lines are =0 (GameServerCS default behavior)
  const nowDate = new Date(nowMs);
  const targetDay = cfg.defaultDayOfWeek;
  const daysDelta = targetDay - nowDate.getDay();
  let candidateMs = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate() + daysDelta,
    cfg.defaultStartHour,
    cfg.defaultStartMinute,
    0,
    0
  ).getTime();

  if (nowMs >= candidateMs + durationMs) {
    candidateMs += weekMs;
  }

  const endMs = candidateMs + durationMs;
  const isLive = nowMs >= candidateMs && nowMs < endMs;
  const countdownMs = isLive ? endMs - nowMs : Math.max(0, candidateMs - nowMs);
  const autoStateCode = isLive
    ? 7
    : cfg.CastleSiegeSpecificState > 0
    ? cfg.CastleSiegeSpecificState
    : countdownMs <= 60 * 60 * 1000
    ? 6
    : countdownMs <= 24 * 60 * 60 * 1000
    ? 5
    : countdownMs <= 3 * 24 * 60 * 60 * 1000
    ? 3
    : 1;

  return {
    enabled: true,
    stateCode: autoStateCode,
    stateLabel: CASTLE_SIEGE_STATE_LABELS[autoStateCode] ?? 'Registration Period',
    isLive,
    nextBattleAt: new Date(candidateMs).toISOString(),
    battleEndAt: new Date(endMs).toISOString(),
    countdownMs,
    formattedCountdown: isLive
      ? `LIVE (${formatCastleSiegeCountdown(countdownMs)} left)`
      : formatCastleSiegeCountdown(countdownMs),
    formattedSchedule: formatScheduleTimestamp(candidateMs),
    source: 'weekly-auto',
  };
}
