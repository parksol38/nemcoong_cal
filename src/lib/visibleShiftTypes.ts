import { selectableShiftTypes } from "./shiftPatterns";
import { ALL_SHIFT_TYPES, type ShiftType } from "./types";
import type { AgencyTheme } from "./agencyTheme";

/** 달력·패턴별로만 기억하는 새 키. 기존 설정·서버 데이터는 읽지 않습니다. */
const STORAGE_KEY = "shift-calendar-visible-shift-types-v1";

function entryKey(calendarId: string, patternId: string): string {
  return `${calendarId}::${patternId}`;
}

function isShiftType(value: unknown): value is ShiftType {
  return (
    typeof value === "string" &&
    (ALL_SHIFT_TYPES as readonly string[]).includes(value)
  );
}

function readStore(): Record<string, ShiftType[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return {};
    const next: Record<string, ShiftType[]> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!Array.isArray(value)) continue;
      const types = value.filter(isShiftType);
      if (types.length > 0) next[key] = types;
    }
    return next;
  } catch {
    return {};
  }
}

function sameTypeSet(a: ShiftType[], b: ShiftType[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((t) => set.has(t));
}

/** 패턴에 맞는 기본 목록. 저장된 커스텀이 없으면 이것을 씁니다. */
export function defaultVisibleShiftTypes(
  patternId?: string | null,
  agency?: AgencyTheme | null,
): ShiftType[] {
  return selectableShiftTypes(patternId, agency);
}

export function getVisibleShiftTypes(
  calendarId: string,
  patternId?: string | null,
  agency?: AgencyTheme | null,
): ShiftType[] {
  const defaults = defaultVisibleShiftTypes(patternId, agency);
  if (!calendarId || !patternId) return defaults;
  const stored = readStore()[entryKey(calendarId, patternId)];
  if (!stored || stored.length === 0) return defaults;
  return stored;
}

/** 기본값과 같으면 키를 지워, 기존 사용자에게 새 기본이 다시 적용되게 합니다. */
export function storeVisibleShiftTypes(
  calendarId: string,
  patternId: string,
  types: ShiftType[],
  agency?: AgencyTheme | null,
) {
  if (typeof window === "undefined" || !calendarId || !patternId) return;
  const unique = [...new Set(types.filter(isShiftType))];
  if (unique.length === 0) return;
  const store = readStore();
  const key = entryKey(calendarId, patternId);
  const defaults = defaultVisibleShiftTypes(patternId, agency);
  if (sameTypeSet(unique, defaults)) {
    delete store[key];
  } else {
    store[key] = unique;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}
