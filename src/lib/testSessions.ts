import { storeAgencyTheme, type AgencyTheme } from "./agencyTheme";
import {
  markCalendarJoined,
  storeCalendarSession,
  unlockDevice,
} from "./types";

export type TestSessionSlotId = "a" | "b";

export interface TestSessionSnapshot {
  slot: TestSessionSlotId;
  label: string;
  displayName: string;
  calendarId: string;
  shareCode: string;
  calendarName: string;
  shiftPattern: string;
  agency: AgencyTheme;
  ownerDeviceId: string | null;
  passwordVersion: number;
  savedAt: string;
}

const STORAGE_PREFIX = "shift-calendar-test-slot-";

/** 앱 관리자 닉네임 — 이 사람이 쓰는 근무표에서만 테스트 전환을 보여 줌 */
export const ADMIN_TEST_DISPLAY_NAME = "박넹소";

/** 예전에 env로 고정했던 관리자 근무표 */
export const ADMIN_TEST_CALENDAR_ID =
  process.env.NEXT_PUBLIC_CALENDAR_ID?.trim() ||
  "4f249c62-27c1-46e0-b632-e978905f204e";

function storageKey(slot: TestSessionSlotId): string {
  return `${STORAGE_PREFIX}${slot}`;
}

function isAdminTestName(name: string | null | undefined): boolean {
  return (name ?? "").trim() === ADMIN_TEST_DISPLAY_NAME;
}

/** 박넹소 근무표(또는 박넹소로 들어온 세션)에서만 테스트 전환 UI를 표시 */
export function shouldShowTestSessionSwitcher(input: {
  calendarId: string;
  displayName: string;
  memberNames?: string[];
}): boolean {
  if (input.calendarId === ADMIN_TEST_CALENDAR_ID) return true;
  if (isAdminTestName(input.displayName)) return true;
  if ((input.memberNames ?? []).some(isAdminTestName)) return true;
  return [loadTestSessionSlot("a"), loadTestSessionSlot("b")].some(
    (slot) =>
      slot?.calendarId === input.calendarId && isAdminTestName(slot.displayName),
  );
}

export function loadTestSessionSlot(
  slot: TestSessionSlotId,
): TestSessionSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TestSessionSnapshot;
    if (!parsed.displayName?.trim() || !parsed.calendarId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveTestSessionSlot(snapshot: TestSessionSnapshot): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(storageKey(snapshot.slot), JSON.stringify(snapshot));
}

export function clearTestSessionSlot(slot: TestSessionSlotId): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(storageKey(slot));
}

/** 저장된 스냅샷을 현재 세션(localStorage)에 적용 */
export function applyTestSessionSlot(
  slot: TestSessionSlotId,
): TestSessionSnapshot | null {
  const snapshot = loadTestSessionSlot(slot);
  if (!snapshot) return null;

  storeCalendarSession(
    snapshot.calendarId,
    snapshot.shareCode,
    snapshot.displayName,
  );
  storeAgencyTheme(snapshot.agency);
  unlockDevice(snapshot.passwordVersion);
  markCalendarJoined();
  return snapshot;
}

export function slotLabel(slot: TestSessionSlotId): string {
  return slot === "a" ? "A" : "B";
}
