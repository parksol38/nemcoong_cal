import type { AgencyTheme } from "./agencyTheme";
import type { Shift, ShiftType } from "./types";
import {
  calcWorkHours,
  formatShiftHoursDisplay,
  getShiftBaseHours,
  getShiftExtraHours,
  SHIFT_DEFAULT_TIMES,
  SHIFT_HOURS,
  SHIFT_LABELS,
  SHIFT_SHORT_LABELS,
  SHIFT_CELL_LABELS,
} from "./types";

export type ShiftPatternId = string;

export type ShiftPatternAgency = AgencyTheme | "both";

export type ShiftPatternDef = {
  id: ShiftPatternId;
  name: string;
  hint: string;
  agency: ShiftPatternAgency;
  rotation: ShiftType[];
};

export const DEFAULT_SHIFT_PATTERN: ShiftPatternId = "police_5_3_10";
export const DEFAULT_FIRE_SHIFT_PATTERN: ShiftPatternId = "fire_3_2_duty_off";
export const DEFAULT_GENERAL_SHIFT_PATTERN: ShiftPatternId = "general_3_2";

/** 경찰·소방 전용 교대 패턴 */
export const SHIFT_PATTERNS: ShiftPatternDef[] = [
  {
    id: "police_5_3_10",
    name: "경찰 5조3교대",
    hint: "주야심비휴 · 주야비비휴 (10일)",
    agency: "police",
    rotation: [
      "day",
      "night",
      "overnight",
      "rest",
      "off",
      "day",
      "night",
      "rest",
      "rest",
      "off",
    ],
  },
  {
    id: "safety_4team_2shift",
    name: "경찰 4조2교대",
    hint: "주-야-비-휴 · 08~18 / 18~08",
    agency: "police",
    rotation: ["day", "night", "rest", "off"],
  },
  {
    id: "safety_3team_2shift_station",
    name: "3조2교대 (경찰 지구대)",
    hint: "주-야-당직-비-휴 변형",
    agency: "police",
    rotation: ["day", "night", "overnight", "rest", "off"],
  },
  {
    id: "safety_21day_cycle",
    name: "21주기 교대 (해경 등)",
    hint: "주/야/비/휴 21일 순환 · 출동·비상대기 반영",
    agency: "police",
    rotation: [
      "day",
      "day",
      "night",
      "rest",
      "off",
      "day",
      "night",
      "night",
      "rest",
      "off",
      "day",
      "day",
      "night",
      "rest",
      "off",
      "overnight",
      "rest",
      "off",
      "day",
      "night",
      "off",
    ],
  },
  {
    id: "alternate_duty",
    name: "격일제",
    hint: "근무(주간) → 비번",
    agency: "police",
    rotation: ["day", "rest"],
  },
  {
    id: "fire_3_2_duty_off",
    name: "3조 2교대 (당-비-휴)",
    hint: "당-비-휴 · 당 09:00~다음날 09:00 (24시간)",
    agency: "fire",
    rotation: ["overnight", "rest", "off"],
  },
  {
    id: "fire_3_2_day_night",
    name: "3조 2교대 (주·야 순환)",
    hint: "주×5 - 야-비-야-비-야-비 (11일) · 주 09~18 / 야 18~09",
    agency: "fire",
    rotation: [
      "day",
      "day",
      "day",
      "day",
      "day",
      "night",
      "rest",
      "night",
      "rest",
      "night",
      "rest",
    ],
  },
  {
    id: "fire_4_2_day_night",
    name: "4조 2교대 (주-야-비-휴)",
    hint: "주-야-비-휴 · 주 09~18 / 야 18~다음날 09:00",
    agency: "fire",
    rotation: ["day", "night", "rest", "off"],
  },
  {
    id: "fire_4_2_duty",
    name: "4조 2교대 (당-비-비-비)",
    hint: "당-비-비-비 · 당 09:00~다음날 09:00 (24시간)",
    agency: "fire",
    rotation: ["overnight", "rest", "rest", "rest"],
  },
  {
    id: "fire_2_1_alternate",
    name: "2조 1교대 (맞교대)",
    hint: "당-비 · 당 09:00~다음날 09:00 (24시간)",
    agency: "fire",
    rotation: ["overnight", "rest"],
  },
  {
    id: "general_2_2",
    name: "2조 2교대",
    hint: "주-야 · 07~19 / 19~07 (12시간) · 소규모 제조·물류",
    agency: "general",
    rotation: ["day", "night"],
  },
  {
    id: "general_3_2",
    name: "3조 2교대",
    hint: "주주야야휴휴 · 12시간 · 생산·물류에서 가장 흔함",
    agency: "general",
    rotation: ["day", "day", "night", "night", "rest", "off"],
  },
  {
    id: "general_4_2",
    name: "4조 2교대",
    hint: "주주휴휴야야휴휴 · 12시간 · 반도체·화학 등",
    agency: "general",
    rotation: ["day", "day", "off", "off", "night", "night", "off", "off"],
  },
  {
    id: "general_4_3",
    name: "4조 3교대",
    hint: "주-오-야-휴 · 8시간 · 병원·발전·시설관리",
    agency: "general",
    rotation: ["day", "night", "overnight", "off"],
  },
  {
    id: "general_3_3",
    name: "3조 3교대",
    hint: "주-오-야 · 8시간 · 휴무는 따로 넣는 형태",
    agency: "general",
    rotation: ["day", "night", "overnight"],
  },
  {
    id: "manual",
    name: "직접 입력",
    hint: "패턴 자동채우기 없음 · 하루씩 등록",
    agency: "both",
    rotation: [],
  },
];

export function defaultPatternForAgency(agency: AgencyTheme): ShiftPatternId {
  if (agency === "fire") return DEFAULT_FIRE_SHIFT_PATTERN;
  if (agency === "general") return DEFAULT_GENERAL_SHIFT_PATTERN;
  return DEFAULT_SHIFT_PATTERN;
}

export function patternsForAgency(agency: AgencyTheme): ShiftPatternDef[] {
  return SHIFT_PATTERNS.filter(
    (p) => p.agency === agency || p.agency === "both",
  );
}

export function resolveShiftPatternId(
  value: string | null | undefined,
): ShiftPatternId {
  const found = SHIFT_PATTERNS.find((p) => p.id === value);
  return found?.id ?? DEFAULT_SHIFT_PATTERN;
}

export function getShiftPattern(
  id: string | null | undefined,
): ShiftPatternDef {
  const resolved = resolveShiftPatternId(id);
  return SHIFT_PATTERNS.find((p) => p.id === resolved) ?? SHIFT_PATTERNS[0]!;
}

/** 소방 패턴이거나, 직접입력+소방 직군이면 당/주/야 명칭 사용 */
export function usesFireShiftNames(
  patternId?: string | null,
  agency?: AgencyTheme | null,
): boolean {
  const pattern = getShiftPattern(patternId);
  if (pattern.agency === "fire") return true;
  if (pattern.agency === "police" || pattern.agency === "general") return false;
  return agency === "fire";
}

const GENERAL_12H_IDS = new Set([
  "general_2_2",
  "general_3_2",
  "general_4_2",
]);
const GENERAL_8H_IDS = new Set(["general_4_3", "general_3_3"]);

function isGeneral12hPattern(patternId?: string | null): boolean {
  return GENERAL_12H_IDS.has(getShiftPattern(patternId).id);
}

function isGeneral8hPattern(patternId?: string | null): boolean {
  return GENERAL_8H_IDS.has(getShiftPattern(patternId).id);
}

/** 일반 8시간 3교대 — 주간·오후·야간 */
export function usesGeneralThreeShiftNames(
  patternId?: string | null,
): boolean {
  return isGeneral8hPattern(patternId);
}

export function patternSupportsFill(id: string | null | undefined): boolean {
  return getShiftPattern(id).rotation.length > 0;
}

export function getShiftTypeLabel(
  type: ShiftType,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): string {
  if (usesFireShiftNames(patternId, agency)) {
    if (type === "overnight") return "당";
    if (type === "day") return "주간";
    if (type === "night") return "야간";
    if (type === "rest") return "비번";
    if (type === "off") return "휴무";
    if (type === "day_support") return "주간자원";
    if (type === "night_support") return "야간자원";
  }
  if (usesGeneralThreeShiftNames(patternId)) {
    if (type === "day") return "주간";
    if (type === "night") return "오후";
    if (type === "overnight") return "야간";
    if (type === "rest") return "비번";
    if (type === "off") return "휴무";
  }
  return SHIFT_LABELS[type];
}

export function getShiftTypeShort(
  type: ShiftType,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): string {
  if (usesFireShiftNames(patternId, agency)) {
    if (type === "overnight") return "당";
    if (type === "day") return "주";
    if (type === "night") return "야";
    if (type === "rest") return "비";
    if (type === "off") return "휴";
    if (type === "day_support") return "주자";
    if (type === "night_support") return "야자";
  }
  if (usesGeneralThreeShiftNames(patternId)) {
    if (type === "day") return "주";
    if (type === "night") return "오";
    if (type === "overnight") return "야";
    if (type === "rest") return "비";
    if (type === "off") return "휴";
  }
  return SHIFT_SHORT_LABELS[type];
}

export function getShiftTypeCell(
  type: ShiftType,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): string {
  if (usesFireShiftNames(patternId, agency)) {
    if (type === "overnight") return "당";
    if (type === "day") return "주간";
    if (type === "night") return "야간";
    if (type === "rest") return "비번";
    if (type === "off") return "휴무";
    if (type === "day_support") return "주자";
    if (type === "night_support") return "야자";
  }
  if (usesGeneralThreeShiftNames(patternId)) {
    if (type === "day") return "주간";
    if (type === "night") return "오후";
    if (type === "overnight") return "야간";
    if (type === "rest") return "비번";
    if (type === "off") return "휴무";
  }
  return SHIFT_CELL_LABELS[type];
}

export function getShiftTypeTimes(
  type: ShiftType,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): { start: string; end: string } | null {
  if (usesFireShiftNames(patternId, agency)) {
    if (type === "day" || type === "day_support") {
      return { start: "09:00", end: "18:00" };
    }
    if (type === "night" || type === "night_support") {
      return { start: "18:00", end: "09:00" };
    }
    if (type === "overnight") {
      return { start: "09:00", end: "09:00" };
    }
    return null;
  }
  if (isGeneral12hPattern(patternId)) {
    if (type === "day" || type === "day_support") {
      return { start: "07:00", end: "19:00" };
    }
    if (type === "night" || type === "night_support") {
      return { start: "19:00", end: "07:00" };
    }
    return null;
  }
  if (isGeneral8hPattern(patternId)) {
    if (type === "day" || type === "day_support") {
      return { start: "07:00", end: "15:00" };
    }
    if (type === "night" || type === "night_support") {
      return { start: "15:00", end: "23:00" };
    }
    if (type === "overnight") {
      return { start: "23:00", end: "07:00" };
    }
    return null;
  }
  return SHIFT_DEFAULT_TIMES[type] ?? null;
}

export function getShiftTypeHint(
  type: ShiftType,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): string {
  const times = getShiftTypeTimes(type, patternId, agency);
  if (!times) {
    if (type === "rest") return usesFireShiftNames(patternId, agency) ? "휴식" : "비번";
    if (type === "off") return usesFireShiftNames(patternId, agency) ? "휴식" : "휴무";
    return "";
  }
  if (times.end <= times.start) {
    const hours = calcWorkHours(times.start, times.end);
    return `${times.start}~다음날 ${times.end} (${hours}시간)`;
  }
  const hours = calcWorkHours(times.start, times.end);
  return `${times.start}~${times.end} (${hours}시간)`;
}

export function getShiftTypeHours(
  type: ShiftType,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): number {
  const times = getShiftTypeTimes(type, patternId, agency);
  if (times) return calcWorkHours(times.start, times.end);
  return SHIFT_HOURS[type] ?? 0;
}

/** 저장된 시간이 없으면 패턴 기본 시간으로 근무시간(숫자) */
export function numericHoursForShift(
  shift: Shift,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): number {
  const base =
    shift.start_time && shift.end_time
      ? getShiftBaseHours(shift)
      : getShiftTypeHours(shift.shift_type, patternId, agency);
  return Math.round((base + getShiftExtraHours(shift)) * 10) / 10;
}

/** 저장된 시간이 없으면 패턴 기본 시간으로 근무시간 표시 */
export function displayHoursForShift(
  shift: Shift,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): string {
  if (shift.start_time && shift.end_time) {
    return formatShiftHoursDisplay(shift);
  }
  const times = getShiftTypeTimes(shift.shift_type, patternId, agency);
  if (!times) return formatShiftHoursDisplay(shift);
  return formatShiftHoursDisplay({
    ...shift,
    start_time: times.start,
    end_time: times.end,
  });
}

export function patternShortLabels(id: string | null | undefined): string[] {
  return getShiftPattern(id).rotation.map((t) => getShiftTypeShort(t, id));
}

const POLICE_TYPE_ORDER: ShiftType[] = [
  "day",
  "night",
  "overnight",
  "day_support",
  "night_support",
  "rest",
  "off",
];

const FIRE_TYPE_ORDER: ShiftType[] = [
  "overnight",
  "day",
  "night",
  "day_support",
  "night_support",
  "rest",
  "off",
];

/**
 * 해당 교대 패턴에 나오는 유형만 반환.
 * 직접입력(manual)은 전체. 주간/야간자원은 공통으로 포함.
 */
export function selectableShiftTypes(
  patternId: string | null | undefined,
  agency?: AgencyTheme | null,
): ShiftType[] {
  const rotation = getShiftPattern(patternId).rotation;
  const order = usesFireShiftNames(patternId, agency)
    ? FIRE_TYPE_ORDER
    : POLICE_TYPE_ORDER;
  if (rotation.length === 0) return [...order];

  const allowed = new Set<ShiftType>(rotation);
  allowed.add("day_support");
  allowed.add("night_support");
  return order.filter((t) => allowed.has(t));
}

/** 범례용 짧은 라벨 (자원 제외) */
export function legendShiftTypes(
  patternId: string | null | undefined,
  agency?: AgencyTheme | null,
): { type: ShiftType; short: string }[] {
  const rotation = getShiftPattern(patternId).rotation;
  const order = usesFireShiftNames(patternId, agency)
    ? FIRE_TYPE_ORDER
    : POLICE_TYPE_ORDER;
  const types =
    rotation.length === 0
      ? order.filter(
          (t) => t !== "day_support" && t !== "night_support",
        )
      : order.filter(
          (t) =>
            rotation.includes(t) &&
            t !== "day_support" &&
            t !== "night_support",
        );
  return types.map((type) => ({
    type,
    short: getShiftTypeShort(type, patternId, agency),
  }));
}
