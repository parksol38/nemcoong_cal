import type { Shift, ShiftType } from "@/lib/types";

const SNAPSHOT_PREFIX = "__SNAPSHOT__";

const SHIFT_TYPES: ShiftType[] = [
  "day",
  "night",
  "overnight",
  "rest",
  "off",
  "day_support",
  "night_support",
];

export interface ShiftSnapshotItem {
  date: string;
  shift_type: ShiftType;
  note: string;
  start_time: string | null;
  end_time: string | null;
  extra_hours: number;
  extra_before_hours: number;
  extra_after_hours: number;
}

function isShiftType(value: unknown): value is ShiftType {
  return typeof value === "string" && SHIFT_TYPES.includes(value as ShiftType);
}

/** 패턴 변경을 되돌리기 위해 이전 근무를 로그에 저장 */
export function encodeShiftSnapshot(shifts: Shift[]): string {
  const items: ShiftSnapshotItem[] = shifts.map((s) => ({
    date: s.date,
    shift_type: s.shift_type,
    note: s.note ?? "",
    start_time: s.start_time ?? null,
    end_time: s.end_time ?? null,
    extra_hours: Number(s.extra_hours) || 0,
    extra_before_hours: Number(s.extra_before_hours) || 0,
    extra_after_hours: Number(s.extra_after_hours) || 0,
  }));
  return `${SNAPSHOT_PREFIX}${JSON.stringify(items)}`;
}

export function decodeShiftSnapshot(note: string | null | undefined): ShiftSnapshotItem[] | null {
  if (!note || !note.startsWith(SNAPSHOT_PREFIX)) return null;
  try {
    const parsed = JSON.parse(note.slice(SNAPSHOT_PREFIX.length)) as unknown;
    if (!Array.isArray(parsed)) return null;
    const items: ShiftSnapshotItem[] = [];
    for (const row of parsed) {
      if (!row || typeof row !== "object") continue;
      const r = row as Record<string, unknown>;
      if (typeof r.date !== "string" || !isShiftType(r.shift_type)) continue;
      items.push({
        date: r.date,
        shift_type: r.shift_type,
        note: typeof r.note === "string" ? r.note : "",
        start_time: typeof r.start_time === "string" ? r.start_time : null,
        end_time: typeof r.end_time === "string" ? r.end_time : null,
        extra_hours: Number(r.extra_hours) || 0,
        extra_before_hours: Number(r.extra_before_hours) || 0,
        extra_after_hours: Number(r.extra_after_hours) || 0,
      });
    }
    return items;
  } catch {
    return null;
  }
}

export function canUndoChangeLog(kind: "single" | "pattern", note: string): boolean {
  if (kind === "single") return true;
  return decodeShiftSnapshot(note) !== null;
}
