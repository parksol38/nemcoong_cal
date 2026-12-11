import type { AgencyTheme } from "./agencyTheme";
import type { ShiftType } from "./types";

/** shiftPatterns와 순환 import가 나지 않게 여기만 정의 */
type CustomPatternDef = {
  id: string;
  name: string;
  hint: string;
  agency: AgencyTheme;
  rotation: ShiftType[];
};

/** 직접 만든 유형만 이 접두사를 씁니다. 기존 프리셋 ID는 건드리지 않습니다. */
export const CUSTOM_PATTERN_PREFIX = "c1:";

const SHIFT_CODE: Record<ShiftType, string> = {
  day: "d",
  night: "n",
  overnight: "o",
  rest: "r",
  off: "f",
  day_support: "ds",
  night_support: "ns",
  duty: "du",
  evening: "ev",
  office: "of",
  leave: "lv",
  training: "tr",
};

const CODE_SHIFT: Record<string, ShiftType> = {
  d: "day",
  n: "night",
  o: "overnight",
  r: "rest",
  f: "off",
  ds: "day_support",
  ns: "night_support",
  du: "duty",
  ev: "evening",
  of: "office",
  lv: "leave",
  tr: "training",
};

const TWO_LETTER_CODES = ["ds", "ns", "du", "ev", "of", "lv", "tr"] as const;

const AGENCIES = new Set<AgencyTheme>(["police", "fire", "general"]);

/** 5조 3교대 → 10일처럼, 주기 일수 = 조 × 2 */
export function cycleDaysForTeams(teams: number): number {
  return Math.max(2, teams) * 2;
}

export function isCustomPatternId(id?: string | null): boolean {
  return (id ?? "").startsWith(CUSTOM_PATTERN_PREFIX);
}

export function builderPalette(
  agency: AgencyTheme,
  _shiftCount: number,
): ShiftType[] {
  if (agency === "fire") {
    return [
      "overnight",
      "day",
      "night",
      "office",
      "rest",
      "off",
      "leave",
      "training",
    ];
  }
  if (agency === "general") {
    return [
      "day",
      "evening",
      "night",
      "duty",
      "rest",
      "off",
      "leave",
      "training",
    ];
  }
  return [
    "day",
    "night",
    "overnight",
    "duty",
    "evening",
    "office",
    "rest",
    "off",
    "leave",
    "training",
  ];
}

export function encodeCustomShiftPattern(input: {
  agency: AgencyTheme;
  teams: number;
  shiftCount: number;
  rotation: ShiftType[];
}): string {
  const codes = input.rotation.map((t) => SHIFT_CODE[t]).join("");
  return `${CUSTOM_PATTERN_PREFIX}${input.agency}:${input.teams}:${input.shiftCount}:${codes}`;
}

export function parseCustomShiftPattern(
  id: string | null | undefined,
): CustomPatternDef | null {
  const raw = (id ?? "").trim();
  if (!raw.startsWith(CUSTOM_PATTERN_PREFIX)) return null;
  const body = raw.slice(CUSTOM_PATTERN_PREFIX.length);
  const parts = body.split(":");
  if (parts.length !== 4) return null;
  const [agencyRaw, teamsRaw, shiftRaw, codes] = parts;
  if (!AGENCIES.has(agencyRaw as AgencyTheme)) return null;
  const agency = agencyRaw as AgencyTheme;
  const teams = Number(teamsRaw);
  const shiftCount = Number(shiftRaw);
  if (!Number.isInteger(teams) || teams < 2 || teams > 12) return null;
  if (!Number.isInteger(shiftCount) || shiftCount < 2 || shiftCount > 4) {
    return null;
  }
  if (!codes) return null;

  const rotation: ShiftType[] = [];
  let i = 0;
  while (i < codes.length) {
    const two = TWO_LETTER_CODES.find((code) => codes.startsWith(code, i));
    if (two) {
      rotation.push(CODE_SHIFT[two]!);
      i += 2;
      continue;
    }
    const type = CODE_SHIFT[codes[i]!];
    if (!type) return null;
    rotation.push(type);
    i += 1;
  }
  if (rotation.length === 0) return null;

  const short = rotation
    .map((t) => {
      if (agency === "fire") {
        if (t === "overnight") return "당";
        if (t === "rest") return "비";
        if (t === "off") return "휴";
      }
      if (t === "day") return "주";
      if (t === "night") return "야";
      if (t === "overnight") return "심";
      if (t === "duty") return "직";
      if (t === "evening") return "오";
      if (t === "office") return "일";
      if (t === "rest") return "비";
      if (t === "off") return "휴";
      if (t === "leave") return "가";
      if (t === "training") return "교";
      return "";
    })
    .join("");

  return {
    id: raw,
    name: `${teams}조 ${shiftCount}교대`,
    hint: `${rotation.length}일 · ${short}`,
    agency,
    rotation,
  };
}
