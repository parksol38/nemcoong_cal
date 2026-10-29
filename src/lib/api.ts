import { addDays, format, parseISO } from "date-fns";
import { errorMentions } from "./errorMessage";
import { getSupabase } from "./supabase";
import {
  defaultPatternForAgency,
  getShiftPattern,
  resolveShiftPatternId,
  type ShiftPatternId,
} from "./shiftPatterns";
import {
  inferAgencyFromPattern,
  isAgencyTheme,
  type AgencyTheme,
} from "./agencyTheme";
import {
  detectDeviceLabel,
  generateShareCode,
  getOrCreateDeviceId,
  SHIFT_LABELS,
  type Calendar,
  type CalendarDevice,
  type CalendarMessage,
  type Shift,
  type ShiftChangeLog,
  type ShiftType,
} from "./types";

export async function createCalendar(
  name: string,
  options?: {
    shiftPattern?: ShiftPatternId | string;
    agency?: AgencyTheme;
    appPassword?: string;
    ownerDeviceId?: string | null;
  },
): Promise<Calendar> {
  const supabase = getSupabase();
  const share_code = generateShareCode();
  const fallback =
    process.env.NEXT_PUBLIC_APP_PASSWORD?.trim() || "930308";
  const password = (options?.appPassword ?? "").trim() || fallback;
  const owner =
    options?.ownerDeviceId?.trim() || getOrCreateDeviceId() || null;
  const agency = isAgencyTheme(options?.agency)
    ? options?.agency
    : inferAgencyFromPattern(options?.shiftPattern);

  const { data, error } = await supabase
    .from("calendars")
    .insert({
      name,
      share_code,
      app_password: password,
      password_version: 1,
      shift_pattern: resolveShiftPatternId(options?.shiftPattern),
      agency,
      owner_device_id: owner,
    })
    .select()
    .single();

  if (error) throw error;
  return data as Calendar;
}

export async function findCalendarByShareCode(
  shareCode: string,
): Promise<Calendar | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendars")
    .select("*")
    .eq("share_code", shareCode.toUpperCase().trim())
    .maybeSingle();

  if (error) throw error;
  return data as Calendar | null;
}

export async function fetchCalendarById(
  calendarId: string,
): Promise<Calendar | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendars")
    .select("*")
    .eq("id", calendarId)
    .maybeSingle();

  if (error) throw error;
  return data as Calendar | null;
}

/** 소유자가 비어 있으면 현재 기기로 한 번 채움 (기존 달력 호환) */
export async function ensureCalendarOwner(
  calendarId: string,
  deviceId: string,
): Promise<Calendar | null> {
  const supabase = getSupabase();
  const current = await fetchCalendarById(calendarId);
  if (!current) return null;
  if (current.owner_device_id) return current;

  const { data, error } = await supabase
    .from("calendars")
    .update({ owner_device_id: deviceId })
    .eq("id", calendarId)
    .is("owner_device_id", null)
    .select()
    .maybeSingle();

  if (error) throw error;
  return (data as Calendar | null) ?? (await fetchCalendarById(calendarId));
}

/** 잠금 검증용: 달력 비밀번호·버전 */
export async function fetchCalendarLockInfo(
  calendarId: string,
): Promise<{ app_password: string; password_version: number } | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendars")
    .select("app_password, password_version")
    .eq("id", calendarId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const row = data as {
    app_password?: string | null;
    password_version?: number | null;
  };

  const fallback =
    process.env.NEXT_PUBLIC_APP_PASSWORD?.trim() || "930308";

  return {
    app_password: (row.app_password ?? "").trim() || fallback,
    password_version:
      typeof row.password_version === "number" && row.password_version > 0
        ? row.password_version
        : 1,
  };
}

/** 달력의 교대유형(패턴) 변경 — 예: 경찰 5조3교대 */
export async function updateCalendarShiftPattern(input: {
  calendarId: string;
  shiftPattern: string;
}): Promise<string> {
  const resolved = resolveShiftPatternId(input.shiftPattern);
  const patternAgency = getShiftPattern(resolved).agency;
  const supabase = getSupabase();
  const patch: Record<string, unknown> = { shift_pattern: resolved };
  if (patternAgency !== "both") {
    patch.agency = patternAgency;
  }
  const { data, error } = await supabase
    .from("calendars")
    .update(patch)
    .eq("id", input.calendarId)
    .select("shift_pattern")
    .single();

  if (error) throw error;
  return (data.shift_pattern as string) ?? resolved;
}

/** 직군(경찰/소방/일반) 변경. 교대유형이 안 맞으면 기본 패턴으로 맞춤 */
export async function updateCalendarAgency(input: {
  calendarId: string;
  agency: AgencyTheme;
  shiftPattern?: string;
}): Promise<{ agency: AgencyTheme; shiftPattern: string }> {
  const agency = isAgencyTheme(input.agency) ? input.agency : "police";
  const current = getShiftPattern(input.shiftPattern);
  const shiftPattern =
    current.agency === agency || current.agency === "both"
      ? resolveShiftPatternId(input.shiftPattern)
      : defaultPatternForAgency(agency);

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendars")
    .update({ agency, shift_pattern: shiftPattern })
    .eq("id", input.calendarId)
    .select("agency, shift_pattern")
    .single();

  if (error) throw error;
  return {
    agency: isAgencyTheme(data.agency) ? data.agency : agency,
    shiftPattern: (data.shift_pattern as string) ?? shiftPattern,
  };
}

/** 소유자: 잠금 비밀번호 변경 */
export async function updateCalendarPassword(input: {
  calendarId: string;
  newPassword: string;
  actorDeviceId: string;
}): Promise<{ app_password: string; password_version: number }> {
  const calendar = await fetchCalendarById(input.calendarId);
  if (!calendar) throw new Error("달력을 찾을 수 없습니다.");

  const ownerId = calendar.owner_device_id?.trim();
  if (ownerId && ownerId !== input.actorDeviceId) {
    throw new Error("소유자만 비밀번호를 바꿀 수 있습니다.");
  }

  const nextPassword = input.newPassword.trim();
  if (nextPassword.length < 4) {
    throw new Error("비밀번호는 4자 이상으로 해 주세요.");
  }

  const prevVersion =
    typeof calendar.password_version === "number" && calendar.password_version > 0
      ? calendar.password_version
      : 1;

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendars")
    .update({
      app_password: nextPassword,
      password_version: prevVersion + 1,
      ...(ownerId ? {} : { owner_device_id: input.actorDeviceId }),
    })
    .eq("id", input.calendarId)
    .select("app_password, password_version")
    .single();

  if (error) throw error;
  return {
    app_password: (data.app_password as string) ?? nextPassword,
    password_version: (data.password_version as number) ?? prevVersion + 1,
  };
}

/** 이 기기가 달력 멤버인지 */
export async function isCalendarDeviceMember(
  calendarId: string,
  deviceId: string,
): Promise<boolean> {
  if (!deviceId) return false;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendar_devices")
    .select("id")
    .eq("calendar_id", calendarId)
    .eq("device_id", deviceId)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data);
}

/** 소유자: 참여자 기기 내보내기 */
export async function removeCalendarDevice(input: {
  calendarId: string;
  targetDeviceId: string;
  actorDeviceId: string;
}): Promise<void> {
  const calendar = await fetchCalendarById(input.calendarId);
  if (!calendar) throw new Error("달력을 찾을 수 없습니다.");

  let ownerId = calendar.owner_device_id?.trim() || "";
  if (!ownerId) {
    await ensureCalendarOwner(input.calendarId, input.actorDeviceId);
    ownerId = input.actorDeviceId;
  }

  if (ownerId !== input.actorDeviceId) {
    throw new Error("소유자만 참여자를 내보낼 수 있습니다.");
  }
  if (input.targetDeviceId === ownerId) {
    throw new Error("소유자 본인은 내보낼 수 없습니다.");
  }

  const supabase = getSupabase();
  const { error } = await supabase
    .from("calendar_devices")
    .delete()
    .eq("calendar_id", input.calendarId)
    .eq("device_id", input.targetDeviceId);

  if (error) throw error;
}

/** 참여자: 이 기기만 근무표에서 나감 */
export async function leaveCalendar(input: {
  calendarId: string;
  deviceId: string;
}): Promise<void> {
  const calendar = await fetchCalendarById(input.calendarId);
  if (!calendar) return;

  const ownerId = calendar.owner_device_id?.trim() || "";
  if (ownerId && ownerId === input.deviceId) {
    throw new Error(
      "소유자는 근무표를 삭제한 뒤에만 탈퇴할 수 있습니다.",
    );
  }

  const supabase = getSupabase();
  const { error } = await supabase
    .from("calendar_devices")
    .delete()
    .eq("calendar_id", input.calendarId)
    .eq("device_id", input.deviceId);

  if (error) throw error;
}

/** 소유자: 근무표와 일정·메시지·접속 기록을 모두 삭제 */
export async function deleteOwnedCalendar(input: {
  calendarId: string;
  actorDeviceId: string;
}): Promise<void> {
  const calendar = await fetchCalendarById(input.calendarId);
  if (!calendar) throw new Error("달력을 찾을 수 없습니다.");

  let ownerId = calendar.owner_device_id?.trim() || "";
  if (!ownerId) {
    await ensureCalendarOwner(input.calendarId, input.actorDeviceId);
    ownerId = input.actorDeviceId;
  }
  if (ownerId !== input.actorDeviceId) {
    throw new Error("소유자만 근무표를 삭제할 수 있습니다.");
  }

  const supabase = getSupabase();
  const { error } = await supabase
    .from("calendars")
    .delete()
    .eq("id", input.calendarId);

  if (error) throw error;
}

export async function fetchShifts(
  calendarId: string,
  monthStart: Date,
  monthEnd: Date,
): Promise<Shift[]> {
  const supabase = getSupabase();
  const from = format(monthStart, "yyyy-MM-dd");
  const to = format(monthEnd, "yyyy-MM-dd");

  const { data, error } = await supabase
    .from("shifts")
    .select("*")
    .eq("calendar_id", calendarId)
    .gte("date", from)
    .lte("date", to)
    .order("date");

  if (error) throw error;
  return (data ?? []) as Shift[];
}

export async function upsertShift(input: {
  calendarId: string;
  date: string;
  shiftType: ShiftType;
  note: string;
  updatedBy: string;
  existingId?: string;
  startTime?: string | null;
  endTime?: string | null;
  extraHours?: number | null;
  extraBeforeHours?: number | null;
  extraAfterHours?: number | null;
}): Promise<Shift> {
  const supabase = getSupabase();

  const extra = Number(input.extraHours);
  const extraHours =
    Number.isFinite(extra) && extra > 0 ? Math.round(extra * 10) / 10 : 0;
  const beforeRaw = Number(input.extraBeforeHours);
  const afterRaw = Number(input.extraAfterHours);
  let extraBefore =
    Number.isFinite(beforeRaw) && beforeRaw > 0
      ? Math.round(beforeRaw * 10) / 10
      : 0;
  let extraAfter =
    Number.isFinite(afterRaw) && afterRaw > 0
      ? Math.round(afterRaw * 10) / 10
      : 0;
  if (extraHours <= 0) {
    extraBefore = 0;
    extraAfter = 0;
  } else {
    // 합이 총 추가시간을 넘지 않게 보정
    const sum = Math.round((extraBefore + extraAfter) * 10) / 10;
    if (sum > extraHours) {
      const scale = extraHours / sum;
      extraBefore = Math.round(extraBefore * scale * 10) / 10;
      extraAfter = Math.round((extraHours - extraBefore) * 10) / 10;
    }
  }

  const payload: Record<string, unknown> = {
    calendar_id: input.calendarId,
    date: input.date,
    shift_type: input.shiftType,
    note: input.note.trim(),
    updated_by: input.updatedBy.trim(),
    start_time: input.startTime ?? null,
    end_time: input.endTime ?? null,
    extra_hours: extraHours,
    extra_before_hours: extraBefore,
    extra_after_hours: extraAfter,
  };

  const write = (body: Record<string, unknown>, existingId?: string) => {
    if (existingId) {
      return supabase.from("shifts").update(body).eq("id", existingId).select("*").single();
    }
    return supabase
      .from("shifts")
      .upsert(body, { onConflict: "calendar_id,date" })
      .select("*")
      .single();
  };

  let existingId = input.existingId;
  let body = { ...payload };
  let { data, error } = await write(body, existingId);

  // 추가시간 컬럼이 아직 없는 DB에서도 기본 근무 저장은 되게 함
  if (error && errorMentions(error, "extra_before_hours", "extra_after_hours", "extra_hours")) {
    const next = { ...body };
    delete next.extra_hours;
    delete next.extra_before_hours;
    delete next.extra_after_hours;
    body = next;
    ({ data, error } = await write(body, existingId));
  }
  if (error && errorMentions(error, "start_time", "end_time")) {
    const next = { ...body };
    delete next.start_time;
    delete next.end_time;
    body = next;
    ({ data, error } = await write(body, existingId));
  }
  // 다른 기기의 예전 id로 update가 0건이면 날짜 기준 upsert로 재시도
  if (error && existingId && (error.code === "PGRST116" || errorMentions(error, "0 rows"))) {
    existingId = undefined;
    ({ data, error } = await write(body, existingId));
  }

  if (error) throw error;
  // 서버 응답에 필드가 빠져도 방금 저장한 값을 유지
  return {
    ...(data as Shift),
    extra_hours: extraHours,
    extra_before_hours: extraBefore,
    extra_after_hours: extraAfter,
    start_time: (body.start_time as string | null | undefined) ?? null,
    end_time: (body.end_time as string | null | undefined) ?? null,
  };
}

export async function deleteShift(shiftId: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from("shifts").delete().eq("id", shiftId);
  if (error) throw error;
}

/** 선택일부터 지정한 일수만큼 근무 일괄 삭제 */
export async function deleteShiftsInRange(input: {
  calendarId: string;
  fromDate: string;
  dayCount: number;
}): Promise<void> {
  const days = Math.max(1, Math.floor(input.dayCount));
  const from = parseISO(input.fromDate);
  const to = format(addDays(from, days - 1), "yyyy-MM-dd");
  const supabase = getSupabase();
  const { error } = await supabase
    .from("shifts")
    .delete()
    .eq("calendar_id", input.calendarId)
    .gte("date", input.fromDate)
    .lte("date", to);

  if (error) throw error;
}

/** 패턴 일괄 저장 */
export async function upsertShiftsBulk(input: {
  calendarId: string;
  updatedBy: string;
  items: {
    date: string;
    shiftType: ShiftType;
    note?: string;
    startTime?: string | null;
    endTime?: string | null;
    extraHours?: number | null;
    extraBeforeHours?: number | null;
    extraAfterHours?: number | null;
  }[];
}): Promise<Shift[]> {
  const supabase = getSupabase();
  const chunkSize = 100;
  const saved: Shift[] = [];

  for (let i = 0; i < input.items.length; i += chunkSize) {
    const chunk = input.items.slice(i, i + chunkSize);
    const payload = chunk.map((item) => ({
      calendar_id: input.calendarId,
      date: item.date,
      shift_type: item.shiftType,
      note: (item.note ?? "").trim(),
      updated_by: input.updatedBy.trim(),
      start_time: item.startTime ?? null,
      end_time: item.endTime ?? null,
      extra_hours: Number(item.extraHours) || 0,
      extra_before_hours: Number(item.extraBeforeHours) || 0,
      extra_after_hours: Number(item.extraAfterHours) || 0,
    }));

    let rows = payload as Record<string, unknown>[];
    let { data, error } = await supabase
      .from("shifts")
      .upsert(rows, { onConflict: "calendar_id,date" })
      .select();

    if (error && errorMentions(error, "extra_before_hours", "extra_after_hours", "extra_hours")) {
      rows = rows.map((row) => {
        const next = { ...row };
        delete next.extra_hours;
        delete next.extra_before_hours;
        delete next.extra_after_hours;
        return next;
      });
      ({ data, error } = await supabase
        .from("shifts")
        .upsert(rows, { onConflict: "calendar_id,date" })
        .select());
    }
    if (error && errorMentions(error, "start_time", "end_time")) {
      rows = rows.map((row) => {
        const next = { ...row };
        delete next.start_time;
        delete next.end_time;
        return next;
      });
      ({ data, error } = await supabase
        .from("shifts")
        .upsert(rows, { onConflict: "calendar_id,date" })
        .select());
    }

    if (error) throw error;
    if (data) saved.push(...(data as Shift[]));
  }

  return saved;
}

export async function fetchChangeLogs(
  calendarId: string,
  from: Date,
  to: Date,
): Promise<ShiftChangeLog[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shift_change_logs")
    .select("*")
    .eq("calendar_id", calendarId)
    .gte("date", format(from, "yyyy-MM-dd"))
    .lte("date", format(to, "yyyy-MM-dd"))
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as ShiftChangeLog[];
}

export async function fetchRecentChangeLogs(
  calendarId: string,
  limit = 4,
): Promise<ShiftChangeLog[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shift_change_logs")
    .select("*")
    .eq("calendar_id", calendarId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw error;
  return (data ?? []) as ShiftChangeLog[];
}

export async function createChangeLog(input: {
  calendarId: string;
  date: string;
  kind: "single" | "pattern";
  fromType?: ShiftType | null;
  toType?: ShiftType | null;
  note?: string;
  patternDays?: number | null;
  updatedBy: string;
  summary: string;
}): Promise<ShiftChangeLog> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("shift_change_logs")
    .insert({
      calendar_id: input.calendarId,
      date: input.date,
      kind: input.kind,
      from_type: input.fromType ?? null,
      to_type: input.toType ?? null,
      note: input.note ?? "",
      pattern_days: input.patternDays ?? null,
      updated_by: input.updatedBy,
      summary: input.summary,
    })
    .select()
    .single();

  if (error) throw error;
  return data as ShiftChangeLog;
}

export function buildSingleChangeSummary(input: {
  updatedBy: string;
  fromType?: ShiftType | null;
  toType: ShiftType;
  note?: string;
}): string {
  const who = input.updatedBy || "누군가";
  const toLabel = SHIFT_LABELS[input.toType];
  if (input.fromType && input.fromType !== input.toType) {
    const fromLabel = SHIFT_LABELS[input.fromType];
    const base = `${who}님이 ${fromLabel} → ${toLabel}(으)로 변경`;
    return input.note ? `${base} · ${input.note}` : base;
  }
  const base = `${who}님이 ${toLabel}(으)로 등록`;
  return input.note ? `${base} · ${input.note}` : base;
}

export function buildPatternChangeSummary(input: {
  updatedBy: string;
  startType: ShiftType;
  patternDays: number;
}): string {
  const who = input.updatedBy || "누군가";
  const daysLabel =
    input.patternDays === 365
      ? "1년"
      : input.patternDays === 180
        ? "6개월"
        : input.patternDays === 90
          ? "3개월"
          : `${input.patternDays}일`;
  return `${who}님이 ${daysLabel} 패턴으로 다시 입력 (시작: ${SHIFT_LABELS[input.startType]})`;
}

export function buildRangeClearSummary(input: {
  updatedBy: string;
  patternDays: number;
}): string {
  const who = input.updatedBy || "누군가";
  const daysLabel =
    input.patternDays === 365
      ? "1년"
      : input.patternDays === 180
        ? "6개월"
        : input.patternDays === 90
          ? "3개월"
          : `${input.patternDays}일`;
  return `${who}님이 ${daysLabel} 근무를 모두 삭제`;
}

export function buildUndoChangeSummary(updatedBy: string): string {
  const who = updatedBy || "누군가";
  return `${who}님이 변경을 취소하고 이전 근무로 되돌림`;
}

function normalizeDeviceDisplayName(name: string): string {
  return name.trim().toLowerCase();
}

/** 같은 브라우저·같은 PC 판별 (Windows PC + 동일 UA 등) */
function physicalDeviceKey(deviceLabel: string, userAgent: string): string {
  const label = deviceLabel.trim() || "기타 기기";
  const ua = userAgent.trim().slice(0, 400);
  if (!ua) return "";
  return `${label}::${ua}`;
}

function pickNewerDevice(
  a: CalendarDevice,
  b: CalendarDevice,
): CalendarDevice {
  const aSeen = new Date(a.last_seen_at).getTime();
  const bSeen = new Date(b.last_seen_at).getTime();
  if (bSeen !== aSeen) return bSeen > aSeen ? b : a;
  const aCreated = new Date(a.created_at).getTime();
  const bCreated = new Date(b.created_at).getTime();
  return bCreated >= aCreated ? b : a;
}

/** 중복 등록 정리 — 같은 PC·브라우저 / 같은 이름·기기 */
async function pruneDuplicateCalendarDevices(input: {
  calendarId: string;
  keepDeviceId: string;
  displayName: string;
  deviceLabel: string;
  userAgent: string;
}): Promise<void> {
  const supabase = getSupabase();
  const normalizedName = normalizeDeviceDisplayName(input.displayName);
  const physicalKey = physicalDeviceKey(input.deviceLabel, input.userAgent);

  const { data, error } = await supabase
    .from("calendar_devices")
    .select("id, device_id, display_name, device_label, user_agent, last_seen_at")
    .eq("calendar_id", input.calendarId);

  if (error) throw error;

  const rows = data ?? [];
  const duplicateIds = rows
    .filter((row) => {
      if (row.device_id === input.keepDeviceId) return false;
      const sameNameAndLabel =
        normalizeDeviceDisplayName(row.display_name ?? "") === normalizedName &&
        row.device_label === input.deviceLabel;
      const samePhysical =
        !!physicalKey &&
        physicalDeviceKey(row.device_label ?? "", row.user_agent ?? "") ===
          physicalKey;
      return sameNameAndLabel || samePhysical;
    })
    .map((row) => row.id);

  if (duplicateIds.length === 0) return;

  const { error: deleteError } = await supabase
    .from("calendar_devices")
    .delete()
    .in("id", duplicateIds);

  if (deleteError) throw deleteError;
}

/** 목록 표시용: device_id · 실제 PC(UA) 기준 최신 1건만 */
function dedupeCalendarDevices(rows: CalendarDevice[]): CalendarDevice[] {
  const byDeviceId = new Map<string, CalendarDevice>();

  for (const row of rows) {
    const prev = byDeviceId.get(row.device_id);
    byDeviceId.set(
      row.device_id,
      prev ? pickNewerDevice(prev, row) : row,
    );
  }

  const byPhysical = new Map<string, CalendarDevice>();
  for (const row of byDeviceId.values()) {
    const key = physicalDeviceKey(row.device_label, row.user_agent);
    if (!key) {
      byPhysical.set(`id:${row.id}`, row);
      continue;
    }
    const prev = byPhysical.get(key);
    byPhysical.set(key, prev ? pickNewerDevice(prev, row) : row);
  }

  return Array.from(byPhysical.values()).sort(
    (a, b) =>
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

/** 이 기기를 달력에 등록(또는 최근 접속 갱신) */
export async function registerCalendarDevice(input: {
  calendarId: string;
  displayName: string;
}): Promise<CalendarDevice | null> {
  const supabase = getSupabase();
  const deviceId = getOrCreateDeviceId();
  const displayName = input.displayName.trim();
  if (!deviceId || !displayName) return null;

  const now = new Date().toISOString();
  const deviceLabel = detectDeviceLabel();
  const userAgent =
    typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 400) : "";

  const { data: existing, error: findError } = await supabase
    .from("calendar_devices")
    .select("*")
    .eq("calendar_id", input.calendarId)
    .eq("device_id", deviceId)
    .maybeSingle();

  if (findError) throw findError;

  let result: CalendarDevice;

  if (existing) {
    const { data, error } = await supabase
      .from("calendar_devices")
      .update({
        display_name: displayName,
        device_label: deviceLabel,
        user_agent: userAgent,
        last_seen_at: now,
      })
      .eq("id", existing.id)
      .select()
      .single();
    if (error) throw error;
    result = data as CalendarDevice;
  } else {
    const { data, error } = await supabase
      .from("calendar_devices")
      .insert({
        calendar_id: input.calendarId,
        device_id: deviceId,
        display_name: displayName,
        device_label: deviceLabel,
        user_agent: userAgent,
        last_seen_at: now,
      })
      .select()
      .single();
    if (error) throw error;
    result = data as CalendarDevice;
  }

  await pruneDuplicateCalendarDevices({
    calendarId: input.calendarId,
    keepDeviceId: deviceId,
    displayName,
    deviceLabel,
    userAgent,
  });

  return result;
}

/** 달력에 등록된 기기 목록 (가입 순, device_id 중복 제거) */
export async function fetchCalendarDevices(
  calendarId: string,
): Promise<CalendarDevice[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendar_devices")
    .select("*")
    .eq("calendar_id", calendarId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return dedupeCalendarDevices((data ?? []) as CalendarDevice[]);
}

/** 가장 최근 공유 메시지 (calendars 컬럼 기반) */
export async function fetchLatestMessage(
  calendarId: string,
): Promise<CalendarMessage | null> {
  const supabase = getSupabase();
  const selects = [
    "id, shared_message, shared_message_by, shared_message_at, shared_message_photo, created_at",
    "id, shared_message, shared_message_by, shared_message_at, created_at",
  ];

  for (const fields of selects) {
    const { data, error } = await supabase
      .from("calendars")
      .select(fields)
      .eq("id", calendarId)
      .maybeSingle();

    if (error) {
      if (error.code === "42703" && fields.includes("shared_message_photo")) {
        continue;
      }
      throw error;
    }
    if (!data) return null;

    const row = data as unknown as {
      id: string;
      shared_message?: string | null;
      shared_message_by?: string | null;
      shared_message_at?: string | null;
      shared_message_photo?: string | null;
      created_at: string;
    };

    const body = (row.shared_message ?? "").trim();
    const photo = (row.shared_message_photo ?? "").trim() || null;
    if (!body && !photo) return null;

    return {
      id: `current-${row.id}`,
      calendar_id: row.id,
      body,
      photo,
      updated_by: row.shared_message_by ?? "",
      created_at: row.shared_message_at ?? row.created_at,
    };
  }

  return null;
}

/** 공유 메시지 이력 (최신순) */
export async function fetchMessageHistory(
  calendarId: string,
  limit = 50,
): Promise<CalendarMessage[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from("calendars")
    .select("id, shared_message_history")
    .eq("id", calendarId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return [];

  const raw = (data as { shared_message_history?: unknown })
    .shared_message_history;
  const list = Array.isArray(raw) ? raw : [];

  return list
    .map((item) => {
      const row = item as Partial<CalendarMessage>;
      return {
        id: String(row.id ?? `${calendarId}-${row.created_at ?? Math.random()}`),
        calendar_id: calendarId,
        body: String(row.body ?? ""),
        updated_by: String(row.updated_by ?? ""),
        created_at: String(row.created_at ?? new Date().toISOString()),
      };
    })
    .filter((m) => m.body.trim())
    .slice(0, limit);
}

/** 공유 메시지 전달 (이력 없이 최신 1건만 유지) */
export async function createCalendarMessage(input: {
  calendarId: string;
  body: string;
  updatedBy: string;
  photo?: string | null;
}): Promise<CalendarMessage> {
  const supabase = getSupabase();
  const body = input.body.trim();
  const photo = (input.photo ?? "").trim() || null;
  const updatedBy = input.updatedBy.trim();
  const createdAt = new Date().toISOString();
  const entry: CalendarMessage = {
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `msg-${Date.now()}`,
    calendar_id: input.calendarId,
    body,
    photo,
    updated_by: updatedBy,
    created_at: createdAt,
  };

  const payloadWithPhoto = {
    shared_message: body,
    shared_message_by: updatedBy,
    shared_message_at: createdAt,
    shared_message_photo: photo,
    shared_message_character: null,
  };
  const payloadNoCharacter = {
    shared_message: body,
    shared_message_by: updatedBy,
    shared_message_at: createdAt,
    shared_message_photo: photo,
  };
  const payloadTextOnly = {
    shared_message: body,
    shared_message_by: updatedBy,
    shared_message_at: createdAt,
  };

  let writeError = (
    await supabase
      .from("calendars")
      .update(payloadWithPhoto)
      .eq("id", input.calendarId)
  ).error;

  if (writeError?.code === "42703") {
    writeError = (
      await supabase
        .from("calendars")
        .update(payloadNoCharacter)
        .eq("id", input.calendarId)
    ).error;
  }

  if (writeError?.code === "42703" && photo) {
    writeError = (
      await supabase
        .from("calendars")
        .update(payloadTextOnly)
        .eq("id", input.calendarId)
    ).error;
    entry.photo = null;
  }

  if (writeError) throw writeError;
  return entry;
}
