"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";
import {
  Clock3,
  Copy,
  Eye,
  EyeOff,
  IdCard,
  KeyRound,
  MonitorSmartphone,
  Moon,
  Palette,
  Save,
  Settings2,
  Smartphone,
  Sun,
  UserMinus,
  Users,
  Wallet,
  X,
  LogOut,
} from "lucide-react";
import {
  fetchCalendarDevices,
  leaveCalendar,
  deleteOwnedCalendar,
  registerCalendarDevice,
  removeCalendarDevice,
  updateCalendarPassword,
  updateCalendarAgency,
  updateCalendarShiftPattern,
} from "@/lib/api";
import { formatUnknownError } from "@/lib/errorMessage";
import { useTheme } from "@/components/ThemeProvider";
import {
  formatDesignVersionLabel,
  formatReleaseVersionLabel,
} from "@/lib/appVersion";
import {
  COLOR_THEME_HINTS,
  COLOR_THEME_LABELS,
  COLOR_THEME_VISUALS,
  getThemeShiftColors,
  AGENCY_OPTIONS,
  storeAgencyTheme,
  type AgencyTheme,
  type AppColorTheme,
} from "@/lib/agencyTheme";
import { useAgencyTheme } from "@/components/AgencyThemeProvider";
import { TestSessionSwitcher } from "@/components/TestSessionSwitcher";
import { shouldShowTestSessionSwitcher } from "@/lib/testSessions";
import {
  defaultPatternForAgency,
  getShiftPattern,
  getShiftTypeCell,
  patternsIncludingCurrent,
} from "@/lib/shiftPatterns";
import {
  availableGrades,
  DEFAULT_HOURLY_RATES,
  DEFAULT_SHIFT_COLORS,
  formatSalaryProfileLabel,
  formatWon,
  getOrCreateDeviceId,
  getSalaryProfile,
  hourlyRatesFromProfile,
  lookupMonthlySalary,
  MONTHLY_STATUTORY_HOURS,
  rankLabel,
  resolveAppTheme,
  SALARY_RANKS,
  SHIFT_COLOR_KEYS,
  SHIFT_COLOR_PALETTE,
  storeHourlyRates,
  storeSalaryProfile,
  storeShiftColors,
  storeShowHoursPreference,
  storeShowPayPreference,
  unlockDevice,
  type AppTheme,
  type CalendarDevice,
  type HourlyRates,
  type SalaryProfile,
  type SalaryRankId,
  type ShiftColorKey,
  type ShiftColors,
  type ThemeSchedule,
} from "@/lib/types";

interface SettingsModalProps {
  open: boolean;
  calendarId: string;
  shareCode: string;
  calendarName: string;
  shiftPattern: string;
  displayName: string;
  ownerDeviceId: string | null;
  appPassword: string;
  passwordVersion: number;
  onPasswordChanged: (next: {
    app_password: string;
    password_version: number;
  }) => void;
  onSessionInvalid: () => void;
  onTestSessionSwitch: () => void;
  onShiftPatternChange?: (patternId: string) => void;
  onAgencyChange?: (agency: AgencyTheme) => void;
  onClose: () => void;
  showHours: boolean;
  onShowHoursChange: (show: boolean) => void;
  showPay: boolean;
  onShowPayChange: (show: boolean) => void;
  hourlyRates: HourlyRates;
  onHourlyRatesChange: (rates: HourlyRates) => void;
  shiftColors: ShiftColors;
  onShiftColorsChange: (colors: ShiftColors) => void;
}

type Tab = "prefs" | "devices";

/** 시급 입력 표시용 천 단위 콤마 (예: 1,000) */
function formatRateInput(value: number | string): string {
  const digits =
    typeof value === "number"
      ? String(Math.max(0, Math.round(value)))
      : value.replace(/[^\d]/g, "");
  if (!digits) return "";
  return Number(digits).toLocaleString("ko-KR");
}

function parseRateInput(raw: string, fallback: number): number {
  const parsed = Number(raw.replace(/[^\d]/g, ""));
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
}

function ratesFromProfile(profile: SalaryProfile): HourlyRates {
  return hourlyRatesFromProfile(profile) ?? { ...DEFAULT_HOURLY_RATES };
}

function isPhoneLike(label: string) {
  return /iPhone|Android 폰|iPad|태블릿/i.test(label);
}

export function SettingsModal({
  open,
  calendarId,
  shareCode,
  calendarName,
  shiftPattern,
  displayName,
  ownerDeviceId,
  appPassword,
  passwordVersion,
  onPasswordChanged,
  onSessionInvalid,
  onTestSessionSwitch,
  onShiftPatternChange,
  onAgencyChange,
  onClose,
  showHours,
  onShowHoursChange,
  showPay,
  onShowPayChange,
  hourlyRates,
  onHourlyRatesChange,
  shiftColors,
  onShiftColorsChange,
}: SettingsModalProps) {
  const [tab, setTab] = useState<Tab>("prefs");
  const [devices, setDevices] = useState<CalendarDevice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateDraft, setRateDraft] = useState({
    day: formatRateInput(hourlyRates.day),
    night: formatRateInput(hourlyRates.night),
    overnight: formatRateInput(hourlyRates.overnight),
  });
  const [salaryProfile, setSalaryProfile] = useState<SalaryProfile>(
    getSalaryProfile,
  );
  const myDeviceId = typeof window !== "undefined" ? getOrCreateDeviceId() : "";
  const isOwner =
    Boolean(myDeviceId) &&
    (ownerDeviceId === myDeviceId || !ownerDeviceId);
  const { agency, colorTheme, setAgency, setColorTheme } = useAgencyTheme();
  const { theme, setTheme, schedule, setSchedule } = useTheme();
  const [editingColorKey, setEditingColorKey] = useState<ShiftColorKey | null>(
    null,
  );
  const [showPassword, setShowPassword] = useState(false);
  const [passwordDraft, setPasswordDraft] = useState(appPassword);
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [kickingId, setKickingId] = useState<string | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawCode, setWithdrawCode] = useState("");
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [draftHours, setDraftHours] = useState(showHours);
  const [draftPay, setDraftPay] = useState(showPay);
  const [draftColors, setDraftColors] = useState(shiftColors);
  const [draftColorTheme, setDraftColorTheme] =
    useState<AppColorTheme>(colorTheme);
  const [draftTheme, setDraftTheme] = useState<AppTheme>(theme);
  const [draftSchedule, setDraftSchedule] = useState<ThemeSchedule>(schedule);
  const [draftPattern, setDraftPattern] = useState(shiftPattern);
  const [draftAgency, setDraftAgency] = useState<AgencyTheme>(agency);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);

  const pattern = getShiftPattern(draftPattern);
  const draftResolvedTheme = resolveAppTheme(draftTheme, draftSchedule);
  const parsedDraftRates: HourlyRates = {
    day: parseRateInput(rateDraft.day, hourlyRates.day),
    night: parseRateInput(rateDraft.night, hourlyRates.night),
    overnight: parseRateInput(rateDraft.overnight, hourlyRates.overnight),
  };

  const prefsDirty = useMemo(() => {
    const ratesChanged =
      parsedDraftRates.day !== hourlyRates.day ||
      parsedDraftRates.night !== hourlyRates.night ||
      parsedDraftRates.overnight !== hourlyRates.overnight;
    const colorsChanged = SHIFT_COLOR_KEYS.some(
      (key) => draftColors[key] !== shiftColors[key],
    );
    const scheduleChanged =
      draftSchedule.lightStart !== schedule.lightStart ||
      draftSchedule.lightEnd !== schedule.lightEnd;
    return (
      draftHours !== showHours ||
      draftPay !== showPay ||
      colorsChanged ||
      draftColorTheme !== colorTheme ||
      draftTheme !== theme ||
      scheduleChanged ||
      draftPattern !== shiftPattern ||
      draftAgency !== agency ||
      JSON.stringify(salaryProfile) !== JSON.stringify(getSalaryProfile()) ||
      ratesChanged ||
      (isOwner && passwordDraft !== appPassword)
    );
  }, [
    agency,
    appPassword,
    colorTheme,
    draftAgency,
    draftColorTheme,
    draftColors,
    draftHours,
    draftPattern,
    draftPay,
    draftSchedule,
    draftTheme,
    hourlyRates,
    isOwner,
    parsedDraftRates.day,
    parsedDraftRates.night,
    parsedDraftRates.overnight,
    passwordDraft,
    salaryProfile,
    schedule.lightEnd,
    schedule.lightStart,
    shiftColors,
    shiftPattern,
    showHours,
    showPay,
    theme,
  ]);

  useEffect(() => {
    if (!open) return;
    setTab("prefs");
    setEditingColorKey(null);
    setShowPassword(false);
    setPasswordDraft(appPassword);
    setPasswordMsg(null);
    setWithdrawOpen(false);
    setWithdrawCode("");
    setWithdrawError(null);
    setSalaryProfile(getSalaryProfile());
    setRateDraft({
      day: formatRateInput(hourlyRates.day),
      night: formatRateInput(hourlyRates.night),
      overnight: formatRateInput(hourlyRates.overnight),
    });
    setDraftHours(showHours);
    setDraftPay(showPay);
    setDraftColors(shiftColors);
    setDraftColorTheme(colorTheme);
    setDraftTheme(theme);
    setDraftSchedule(schedule);
    setDraftPattern(shiftPattern);
    setDraftAgency(agency);
    setSavingPrefs(false);
    setPrefsSaved(false);
    // 모달을 열 때만 현재 저장값을 초안으로 불러옴
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    if (tab === "devices") {
      setLoading(true);
      setError(null);
    }

    const loadDevices = async () => {
      const name = displayName.trim();
      if (name) {
        try {
          await registerCalendarDevice({ calendarId, displayName: name });
        } catch {
          // 등록 실패해도 목록은 시도
        }
      }
      return fetchCalendarDevices(calendarId);
    };

    loadDevices()
      .then((list) => {
        if (!cancelled) setDevices(list);
      })
      .catch(() => {
        if (!cancelled) {
          if (tab === "devices") {
            setError(
              "접속 이력을 불러오지 못했어요. migrate-calendar-devices.sql 실행이 필요할 수 있어요.",
            );
          }
          setDevices([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, calendarId, tab, displayName]);

  const applyProfileRates = (nextProfile: SalaryProfile) => {
    const rates = ratesFromProfile(nextProfile);
    setSalaryProfile(nextProfile);
    setRateDraft({
      day: formatRateInput(rates.day),
      night: formatRateInput(rates.night),
      overnight: formatRateInput(rates.overnight),
    });
    setPrefsSaved(false);
  };

  const handleWorkAgencyChange = (nextAgency: AgencyTheme) => {
    setDraftAgency(nextAgency);
    const current = getShiftPattern(draftPattern);
    if (current.agency !== nextAgency && current.agency !== "both") {
      setDraftPattern(defaultPatternForAgency(nextAgency));
    }
    if (nextAgency === "fire" || nextAgency === "police") {
      applyProfileRates({ ...salaryProfile, agency: nextAgency });
    }
    setPrefsSaved(false);
  };

  const handlePatternChange = (nextPattern: string) => {
    if (!isOwner || nextPattern === draftPattern) return;
    setDraftPattern(nextPattern);
    const patternAgency = getShiftPattern(nextPattern).agency;
    if (
      patternAgency === "fire" ||
      patternAgency === "police" ||
      patternAgency === "general"
    ) {
      setDraftAgency(patternAgency);
      if (patternAgency !== "general" && salaryProfile.agency !== patternAgency) {
        applyProfileRates({ ...salaryProfile, agency: patternAgency });
      }
    }
    setPrefsSaved(false);
  };

  const handleRankChange = (rankId: SalaryRankId) => {
    const grades = availableGrades(rankId);
    const grade = grades.includes(salaryProfile.grade)
      ? salaryProfile.grade
      : (grades[0] ?? 1);
    applyProfileRates({ ...salaryProfile, rankId, grade });
  };

  const handleGradeChange = (grade: number) => {
    applyProfileRates({ ...salaryProfile, grade });
  };

  const resetRates = () => {
    applyProfileRates(salaryProfile);
  };

  const monthlyBase = lookupMonthlySalary(
    salaryProfile.rankId,
    salaryProfile.grade,
  );
  const gradeOptions = availableGrades(salaryProfile.rankId);

  const setColor = (key: ShiftColorKey, hex: string) => {
    setDraftColors((prev) => ({ ...prev, [key]: hex }));
    setPrefsSaved(false);
  };

  const resetColors = () => {
    setDraftColors({ ...DEFAULT_SHIFT_COLORS });
    setEditingColorKey(null);
    setPrefsSaved(false);
  };

  const requestClose = () => {
    if (prefsDirty && !window.confirm("저장하지 않은 변경이 있어요. 닫을까요?")) {
      return;
    }
    onClose();
  };

  const savePasswordIfNeeded = async () => {
    if (!isOwner || !myDeviceId || passwordDraft === appPassword) return;
    const next = await updateCalendarPassword({
      calendarId,
      newPassword: passwordDraft,
      actorDeviceId: myDeviceId,
    });
    unlockDevice(next.password_version);
    onPasswordChanged(next);
    setPasswordMsg("비밀번호를 저장했습니다. 다른 기기는 다시 잠금 해제해야 해요.");
  };

  const handleSavePrefs = async () => {
    if (savingPrefs) return;
    setSavingPrefs(true);
    setPasswordMsg(null);
    setError(null);
    try {
      storeSalaryProfile(salaryProfile);
      storeHourlyRates(parsedDraftRates);
      onHourlyRatesChange(parsedDraftRates);
      setRateDraft({
        day: formatRateInput(parsedDraftRates.day),
        night: formatRateInput(parsedDraftRates.night),
        overnight: formatRateInput(parsedDraftRates.overnight),
      });

      storeShowHoursPreference(draftHours);
      onShowHoursChange(draftHours);
      storeShowPayPreference(draftPay);
      onShowPayChange(draftPay);

      storeShiftColors(draftColors);
      onShiftColorsChange(draftColors);

      setColorTheme(draftColorTheme);
      setTheme(draftTheme);
      setSchedule(draftSchedule);

      storeAgencyTheme(draftAgency);
      setAgency(draftAgency);

      if (isOwner && draftPattern !== shiftPattern) {
        const savedPattern = await updateCalendarShiftPattern({
          calendarId,
          shiftPattern: draftPattern,
        });
        onShiftPatternChange?.(savedPattern);
      }

      if (isOwner && draftAgency !== agency) {
        try {
          const saved = await updateCalendarAgency({
            calendarId,
            agency: draftAgency,
            shiftPattern: draftPattern,
          });
          onAgencyChange?.(saved.agency);
          onShiftPatternChange?.(saved.shiftPattern);
          setDraftPattern(saved.shiftPattern);
        } catch {
          // 로컬 직군은 이미 반영. 달력 저장 실패는 다음에 다시 시도
        }
      } else if (draftAgency !== agency) {
        onAgencyChange?.(draftAgency);
      }

      await savePasswordIfNeeded();
      setPrefsSaved(true);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "설정을 저장하지 못했습니다.",
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const copyShareCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      setPasswordMsg("코드 복사에 실패했습니다.");
    }
  };

  const kickDevice = async (device: CalendarDevice) => {
    if (!myDeviceId || !isOwner) return;
    if (device.device_id === myDeviceId) return;
    const ok = window.confirm(
      `${device.display_name || "이름 없음"} 님을 이 근무표에서 내보낼까요?`,
    );
    if (!ok) return;
    setKickingId(device.id);
    setError(null);
    try {
      await removeCalendarDevice({
        calendarId,
        targetDeviceId: device.device_id,
        actorDeviceId: myDeviceId,
      });
      setDevices((prev) => prev.filter((d) => d.id !== device.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "내보내기에 실패했습니다.");
    } finally {
      setKickingId(null);
    }
  };

  const confirmWithdraw = async () => {
    if (!myDeviceId || withdrawing) return;
    if (isOwner && withdrawCode.trim().toUpperCase() !== shareCode.trim().toUpperCase()) {
      setWithdrawError("공유 코드가 일치하지 않습니다.");
      return;
    }
    setWithdrawing(true);
    setWithdrawError(null);
    try {
      if (isOwner) {
        await deleteOwnedCalendar({
          calendarId,
          actorDeviceId: myDeviceId,
        });
      } else {
        await leaveCalendar({
          calendarId,
          deviceId: myDeviceId,
        });
      }
      onSessionInvalid();
    } catch (e) {
      const msg = formatUnknownError(e, "탈퇴에 실패했습니다.");
      if (/row-level security|42501|permission denied/i.test(msg)) {
        setWithdrawError(
          "삭제 권한이 없습니다. Supabase에서 migrate-account-withdrawal.sql 을 실행해 주세요.",
        );
      } else {
        setWithdrawError(msg);
      }
    } finally {
      setWithdrawing(false);
    }
  };

  if (!open) return null;

  return (
    <>
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="닫기"
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-fade-in"
        onClick={requestClose}
      />
      <div className="relative z-10 flex w-full max-w-md flex-col animate-sheet-up rounded-t-3xl bg-white shadow-2xl dark:bg-[#161B22] dark:shadow-black/40 sm:mx-4 sm:animate-scale-in sm:rounded-3xl">
        <div className="sticky top-0 z-20 shrink-0 rounded-t-3xl bg-white dark:bg-[#161B22] sm:rounded-t-3xl">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 dark:border-white/10">
          <div>
            <p className="text-xs font-medium text-gray-400">설정</p>
            <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100">앱 정보</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => void handleSavePrefs()}
              className={`inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold transition active:scale-95 disabled:opacity-60 ${
                prefsDirty
                  ? "bg-accent text-white"
                  : prefsSaved
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-gray-100 text-gray-500 dark:bg-white/10 dark:text-gray-300"
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              {savingPrefs ? "저장…" : prefsSaved && !prefsDirty ? "저장됨" : "저장"}
            </button>
            <button
              type="button"
              onClick={requestClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition active:scale-95 dark:bg-white/10 dark:text-gray-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex gap-1 border-b border-gray-100 px-3 pt-2 dark:border-white/10 sm:px-4">
          <TabButton
            active={tab === "prefs"}
            onClick={() => setTab("prefs")}
            icon={<Settings2 className="h-3.5 w-3.5" />}
            label="사용자지정"
          />
          <TabButton
            active={tab === "devices"}
            onClick={() => setTab("devices")}
            icon={<Users className="h-3.5 w-3.5" />}
            label="접속한 사람"
          />
        </div>
        </div>

        <div className="max-h-[55vh] space-y-2.5 overflow-y-auto px-5 py-4">
          {tab === "prefs" ? (
            <div className="space-y-3">
              <div className="rounded-2xl border-2 border-accent/30 bg-accent/5 px-3 py-3 dark:border-accent/40 dark:bg-accent/10">
                <div className="mb-2.5 flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                    <IdCard className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      직군 · 급여
                    </p>
                    <p className="text-[10px] leading-snug text-gray-500 dark:text-gray-400">
                      경찰·소방은 계급·호봉으로 시급을 맞추고, 일반은 아래에서
                      시급을 직접 넣어요.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <p className="mb-1 text-[10px] font-semibold text-gray-500">
                      직군
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {AGENCY_OPTIONS.map((opt) => {
                        const selected = draftAgency === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            disabled={!isOwner}
                            onClick={() => handleWorkAgencyChange(opt.id)}
                            className={`rounded-lg border px-2 py-1.5 text-[12px] font-semibold transition active:scale-[0.98] disabled:opacity-60 ${
                              selected
                                ? "border-accent bg-accent/10 text-accent"
                                : "border-gray-200 bg-white text-gray-700 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-200"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {draftAgency === "general" ? (
                    <p className="text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                      일반은 경찰·소방 봉급표가 없어요. 아래에서 시급을 직접
                      넣으면 예상 월급을 볼 수 있어요.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="block min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold text-gray-500">
                        계급
                      </span>
                      <select
                        value={salaryProfile.rankId}
                        onChange={(e) =>
                          handleRankChange(e.target.value as SalaryRankId)
                        }
                        className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-[12px] outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100"
                      >
                        {SALARY_RANKS.map((rank) => (
                          <option key={rank.id} value={rank.id}>
                            {rankLabel(rank, salaryProfile.agency)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block text-[10px] font-semibold text-gray-500">
                        호봉
                      </span>
                      <select
                        value={salaryProfile.grade}
                        onChange={(e) =>
                          handleGradeChange(Number(e.target.value))
                        }
                        className="w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-[12px] outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100"
                      >
                        {gradeOptions.map((g) => (
                          <option key={g} value={g}>
                            {g}호봉
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="rounded-xl bg-white px-3 py-2.5 dark:bg-[#0B0F14]">
                    <p className="text-[10px] font-medium text-gray-400">
                      봉급표 기본급 · {formatSalaryProfileLabel(salaryProfile)}
                    </p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-gray-900 dark:text-gray-100">
                      {monthlyBase != null ? formatWon(monthlyBase) : "—"}
                    </p>
                    <p className="mt-1 text-[10px] leading-snug text-gray-400">
                      공무원보수규정(2026) 기준. 통상시급 ≈ 기본급 ÷{" "}
                      {MONTHLY_STATUTORY_HOURS}시간. 실제 수당·공제와는 다를 수
                      있어요.
                    </p>
                  </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-gray-100 bg-gray-50/80 px-3.5 py-3.5 dark:border-white/10 dark:bg-white/5">
                <p className="text-[11px] font-semibold text-gray-500">이 근무표</p>
                <p className="mt-1 text-sm font-bold text-gray-900 dark:text-gray-100">
                  {calendarName}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  교대 유형 · {pattern.name}
                </p>
                <div className="mt-2 max-h-44 space-y-1 overflow-y-auto rounded-xl border border-gray-200 bg-white p-1.5 dark:border-white/10 dark:bg-[#0B0F14]">
                  {patternsIncludingCurrent(draftPattern, draftAgency).map((p) => {
                    const selected = draftPattern === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={!isOwner}
                        onClick={() => handlePatternChange(p.id)}
                        className={`w-full rounded-lg px-2.5 py-2 text-left transition active:scale-[0.99] disabled:opacity-60 ${
                          selected
                            ? "bg-accent/10 ring-1 ring-accent"
                            : "hover:bg-gray-50 dark:hover:bg-white/5"
                        }`}
                      >
                        <p
                          className={`text-[12px] font-semibold ${selected ? "text-accent" : "text-gray-800 dark:text-gray-100"}`}
                        >
                          {p.name}
                        </p>
                        <p className="text-[10px] leading-snug text-gray-500">
                          {p.hint}
                        </p>
                      </button>
                    );
                  })}
                </div>
                {!isOwner ? (
                  <p className="mt-1 text-[10px] text-gray-400">
                    교대 유형은 만든 사람만 바꿀 수 있어요.
                  </p>
                ) : null}
                <div className="mt-3 flex items-center gap-2">
                  <div className="min-w-0 flex-1 rounded-xl bg-white px-3 py-2 dark:bg-[#0B0F14]">
                    <p className="text-[10px] text-gray-400">공유 코드</p>
                    <p className="font-mono text-lg font-bold tracking-[0.2em] text-accent">
                      {shareCode}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyShareCode()}
                    className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-accent/10 px-3 text-xs font-semibold text-accent transition active:scale-95"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedCode ? "복사됨" : "복사"}
                  </button>
                </div>
              </div>

              {isOwner ? (
                <div className="rounded-2xl border border-gray-100 bg-gray-50/80 px-3.5 py-3.5 dark:border-white/10 dark:bg-white/5">
                  <div className="mb-2 flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-accent" />
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      잠금 비밀번호
                    </p>
                    <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent">
                      소유자
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={passwordDraft}
                        onChange={(e) => {
                          setPasswordDraft(e.target.value);
                          setPrefsSaved(false);
                        }}
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 pr-10 text-sm outline-none focus:border-accent dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute top-1/2 right-2 -translate-y-1/2 text-gray-400"
                        aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                  {passwordMsg ? (
                    <p className="mt-2 text-[11px] leading-relaxed text-gray-500">
                      {passwordMsg}
                    </p>
                  ) : (
                    <p className="mt-2 text-[10px] text-gray-400">
                      위쪽 저장을 누르면 반영돼요. 바꾸면 다른 기기는 다시 잠금
                      해제해야 해요.
                    </p>
                  )}
                </div>
              ) : null}

              <div className="rounded-2xl border border-gray-100 bg-gray-50/80 px-3.5 py-3.5 dark:border-white/10 dark:bg-white/5">
                <div className="mb-3 flex items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                    <Palette className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      앱 테마
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                      배경·버튼 색만 바뀝니다. 기본은 주간·야간·심야 등
                      원래 근무색을 유지하고, 소방·경찰은 근무색도 함께
                      바뀝니다.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      "default",
                      "fire",
                      "police",
                    ] as const satisfies readonly AppColorTheme[]
                  ).map((id) => {
                    const selected = draftColorTheme === id;
                    const visual = COLOR_THEME_VISUALS[id];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setDraftColorTheme(id);
                          setPrefsSaved(false);
                          if (id === "default") {
                            setDraftColors({ ...DEFAULT_SHIFT_COLORS });
                          } else {
                            setDraftColors(getThemeShiftColors(id));
                          }
                        }}
                        className={`rounded-2xl border-2 px-2.5 py-3 text-left transition active:scale-[0.98] ${
                          selected
                            ? "border-accent bg-accent/10 dark:bg-accent/15"
                            : "border-gray-200 bg-white dark:border-white/10 dark:bg-[#0B0F14]"
                        }`}
                      >
                        <span
                          className="mb-1.5 inline-flex h-4 w-4 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: visual.accent }}
                        />
                        <p
                          className={`text-sm font-bold ${selected ? "text-accent" : "text-gray-800 dark:text-gray-200"}`}
                        >
                          {COLOR_THEME_LABELS[id]}
                        </p>
                        <p className="text-[10px] text-gray-400">
                          {COLOR_THEME_HINTS[id]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-gray-100 bg-gray-50/80 px-3.5 py-3.5 dark:border-white/10 dark:bg-white/5">
                <div className="mb-3 flex items-center gap-2">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                    {draftResolvedTheme === "dark" ? (
                      <Moon className="h-4 w-4" />
                    ) : (
                      <Sun className="h-4 w-4" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      화면 밝기
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                      화면 전체 밝기를 선택하세요. 기본은 밝음입니다.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      {
                        id: "light" as AppTheme,
                        label: "밝음",
                        hint: "기본",
                        icon: Sun,
                      },
                      {
                        id: "dark" as AppTheme,
                        label: "어두움",
                        hint: "야간",
                        icon: Moon,
                      },
                      {
                        id: "schedule" as AppTheme,
                        label: "시간대",
                        hint: "자동",
                        icon: Clock3,
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = draftTheme === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setDraftTheme(opt.id);
                          setPrefsSaved(false);
                        }}
                        className={`rounded-2xl border-2 px-2.5 py-3 text-left transition active:scale-[0.98] ${
                          selected
                            ? "border-accent bg-accent/10 dark:bg-accent/15"
                            : "border-gray-200 bg-white dark:border-white/10 dark:bg-[#0B0F14]"
                        }`}
                      >
                        <Icon
                          className={`mb-1.5 h-4 w-4 ${selected ? "text-accent" : "text-gray-400"}`}
                        />
                        <p
                          className={`text-sm font-bold ${selected ? "text-accent" : "text-gray-800 dark:text-gray-200"}`}
                        >
                          {opt.label}
                        </p>
                        <p className="text-[10px] text-gray-400">{opt.hint}</p>
                      </button>
                    );
                  })}
                </div>

                {draftTheme === "schedule" ? (
                  <div className="mt-3 rounded-2xl border border-gray-200 bg-white p-3 dark:border-white/10 dark:bg-[#0B0F14]">
                    <p className="mb-2 text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                      밝게 둘 시간
                    </p>
                    {/* time 입력은 가로가 넓어 나란히 두면 잘리므로 세로 배치 */}
                    <div className="flex flex-col gap-2">
                      <label className="block min-w-0">
                        <span className="mb-1 block text-[10px] text-gray-400">
                          시작
                        </span>
                        <input
                          type="time"
                          value={draftSchedule.lightStart}
                          onChange={(e) => {
                            setDraftSchedule({
                              ...draftSchedule,
                              lightStart:
                                e.target.value || draftSchedule.lightStart,
                            });
                            setPrefsSaved(false);
                          }}
                          className="box-border w-full min-w-0 max-w-full rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-2 text-[15px] tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-white/10 dark:bg-white/5 dark:text-gray-100 [&::-webkit-datetime-edit]:min-w-0 [&::-webkit-datetime-edit]:p-0"
                        />
                      </label>
                      <label className="block min-w-0">
                        <span className="mb-1 block text-[10px] text-gray-400">
                          끝
                        </span>
                        <input
                          type="time"
                          value={draftSchedule.lightEnd}
                          onChange={(e) => {
                            setDraftSchedule({
                              ...draftSchedule,
                              lightEnd: e.target.value || draftSchedule.lightEnd,
                            });
                            setPrefsSaved(false);
                          }}
                          className="box-border w-full min-w-0 max-w-full rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-2 text-[15px] tabular-nums outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 dark:border-white/10 dark:bg-white/5 dark:text-gray-100 [&::-webkit-datetime-edit]:min-w-0 [&::-webkit-datetime-edit]:p-0"
                        />
                      </label>
                    </div>
                    <p className="mt-2 text-[10px] leading-snug text-gray-400">
                      이 시간대는 밝음, 그 외는 어두움으로 바뀝니다. 자정을
                      넘는 설정도 가능합니다.
                    </p>
                  </div>
                ) : null}

              <div className="mt-3 border-t border-gray-200/80 pt-3 dark:border-white/10">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                    근무 색상
                  </p>
                  <button
                    type="button"
                    onClick={resetColors}
                    className="text-[10px] font-semibold text-accent transition active:opacity-70"
                  >
                    기본색
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {SHIFT_COLOR_KEYS.map((key) => {
                    const selected = editingColorKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setEditingColorKey((prev) =>
                            prev === key ? null : key,
                          )
                        }
                        className={`flex flex-col items-center gap-1 rounded-xl p-1 transition active:scale-[0.97] ${
                          selected
                            ? "bg-accent/10 ring-2 ring-accent"
                            : "hover:bg-black/5 dark:hover:bg-white/5"
                        }`}
                        aria-label={`${getShiftTypeCell(key, draftPattern)} 색상 고르기`}
                        aria-pressed={selected}
                      >
                        <span className="text-[10px] font-semibold text-gray-500">
                          {getShiftTypeCell(key, draftPattern)}
                        </span>
                        <span
                          className="block h-9 w-full rounded-lg border border-black/10 shadow-sm dark:border-white/15"
                          style={{ backgroundColor: draftColors[key] }}
                        />
                      </button>
                    );
                  })}
                </div>
                {editingColorKey ? (
                  <div className="mt-2.5 rounded-2xl border border-gray-200 bg-white p-2.5 dark:border-white/10 dark:bg-[#0B0F14]">
                    <p className="mb-2 text-[10px] font-medium text-gray-500 dark:text-gray-400">
                      {getShiftTypeCell(editingColorKey, draftPattern)} 색 선택
                    </p>
                    <div className="grid grid-cols-8 gap-1.5">
                      {SHIFT_COLOR_PALETTE.map((hex) => {
                        const active =
                          draftColors[editingColorKey].toUpperCase() ===
                          hex.toUpperCase();
                        return (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setColor(editingColorKey, hex)}
                            aria-label={`색상 ${hex}`}
                            aria-pressed={active}
                            className={`aspect-square rounded-lg border transition active:scale-95 ${
                              active
                                ? "border-accent ring-2 ring-accent ring-offset-1 dark:ring-offset-[#0B0F14]"
                                : "border-black/10 dark:border-white/15"
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 text-[10px] leading-snug text-gray-400">
                    주·야·심·비·휴 네모를 누른 뒤 색을 고르세요. 주자·야자는
                    주간·야간 색을 따릅니다.
                  </p>
                )}
              </div>
              </div>

              <div className="rounded-2xl border border-gray-100 bg-gray-50/80 px-3 py-3 dark:border-white/10 dark:bg-white/5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                    <Wallet className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      예상 월급 보기
                    </p>
                    <p className="text-[10px] leading-snug text-gray-500 dark:text-gray-400">
                      근무시간 그래프에서 시급·월급 추정치를 봅니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draftPay}
                    aria-label="예상 월급 보기"
                    onClick={() => {
                      setDraftPay(!draftPay);
                      setPrefsSaved(false);
                    }}
                    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                      draftPay ? "bg-accent" : "bg-gray-300 dark:bg-white/20"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                        draftPay ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                {draftPay ? (
                  <div className="mt-2.5 space-y-2.5 border-t border-gray-200/80 pt-2.5 dark:border-white/10">
                    <div className="mb-0.5 flex items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold text-gray-500">
                        시급 추정 (원)
                      </p>
                      <button
                        type="button"
                        onClick={resetRates}
                        className="text-[10px] font-semibold text-accent transition active:opacity-70"
                      >
                        봉급표로 다시 맞추기
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { key: "day" as const, label: "주간" },
                          { key: "night" as const, label: "야간" },
                          { key: "overnight" as const, label: getShiftTypeCell("overnight", draftPattern) },
                        ] as const
                      ).map((row) => (
                        <label key={row.key} className="block min-w-0">
                          <span className="mb-0.5 block text-center text-[10px] font-semibold text-gray-500">
                            {row.label}
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={rateDraft[row.key]}
                            onChange={(e) => {
                              const digits = e.target.value.replace(
                                /[^\d]/g,
                                "",
                              );
                              setRateDraft((prev) => ({
                                ...prev,
                                [row.key]: formatRateInput(digits),
                              }));
                              setPrefsSaved(false);
                            }}
                            className="w-full rounded-lg border border-gray-200 bg-white px-1.5 py-1.5 text-center text-[12px] tabular-nums outline-none focus:border-accent focus:ring-1 focus:ring-accent/20 dark:border-white/10 dark:bg-[#0B0F14] dark:text-gray-100"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="rounded-2xl border border-gray-100 bg-gray-50/80 px-3.5 py-3.5 dark:border-white/10 dark:bg-white/5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                    <Clock3 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                          근무시간 보기
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                          켜면 달력 칸에 근무시간 숫자가 함께 표시됩니다.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={draftHours}
                        aria-label="근무시간 보기"
                        onClick={() => {
                          setDraftHours(!draftHours);
                          setPrefsSaved(false);
                        }}
                        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                          draftHours ? "bg-accent" : "bg-gray-300 dark:bg-white/20"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                            draftHours ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {shouldShowTestSessionSwitcher({
                calendarId,
                displayName,
                memberNames: devices.map((device) => device.display_name),
              }) ? (
                <TestSessionSwitcher
                  displayName={displayName}
                  calendarId={calendarId}
                  shareCode={shareCode}
                  calendarName={calendarName}
                  shiftPattern={shiftPattern}
                  agency={agency}
                  ownerDeviceId={ownerDeviceId}
                  passwordVersion={passwordVersion}
                  onSwitched={onTestSessionSwitch}
                />
              ) : null}

              <div className="rounded-2xl border border-gray-200 bg-gray-50 px-3.5 py-3 dark:border-white/10 dark:bg-white/5">
                <div className="flex items-start gap-2">
                  <LogOut className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                      이 기기에서 나가기
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                      첫 화면으로 돌아갑니다. 근무표는 삭제되지 않고, 공유
                      코드로 다시 들어올 수 있어요.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const ok = window.confirm(
                          "이 기기에서 근무표를 나갈까요? 근무표는 그대로 남습니다.",
                        );
                        if (!ok) return;
                        onSessionInvalid();
                      }}
                      className="mt-2.5 h-9 rounded-xl bg-gray-900 px-3 text-xs font-semibold text-white transition active:scale-95 dark:bg-white dark:text-gray-900"
                    >
                      나가기
                    </button>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-rose-100 bg-rose-50/70 px-3.5 py-3 dark:border-rose-500/20 dark:bg-rose-500/10">
                <div className="flex items-start gap-2">
                  <LogOut className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                      계정 탈퇴
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-rose-600/90 dark:text-rose-300/80">
                      {isOwner
                        ? "이 앱은 로그인 계정이 없습니다. 탈퇴하면 이 근무표와 일정·메시지가 삭제되고, 함께 보던 사람도 더 이상 볼 수 없습니다."
                        : "이 앱은 로그인 계정이 없습니다. 탈퇴하면 이 근무표에서 나가고, 이 기기의 접속 정보가 삭제됩니다. 근무표 자체는 남아 있습니다."}
                    </p>
                    {withdrawOpen ? (
                      <div className="mt-3 space-y-2">
                        {isOwner ? (
                          <label className="block">
                            <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300">
                              삭제를 확인하려면 공유 코드 {shareCode} 를 입력하세요
                            </span>
                            <input
                              value={withdrawCode}
                              onChange={(e) => setWithdrawCode(e.target.value)}
                              autoCapitalize="characters"
                              className="mt-1 w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm tracking-widest dark:border-rose-500/30 dark:bg-[#0B0F14] dark:text-gray-100"
                              placeholder={shareCode}
                            />
                          </label>
                        ) : null}
                        {withdrawError ? (
                          <p className="text-[11px] leading-relaxed text-rose-700 dark:text-rose-300">
                            {withdrawError}
                          </p>
                        ) : null}
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={withdrawing}
                            onClick={() => {
                              setWithdrawOpen(false);
                              setWithdrawError(null);
                              setWithdrawCode("");
                            }}
                            className="h-10 flex-1 rounded-xl bg-white text-xs font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-200"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            disabled={withdrawing}
                            onClick={() => void confirmWithdraw()}
                            className="h-10 flex-[1.4] rounded-xl bg-rose-600 text-xs font-semibold text-white disabled:opacity-60"
                          >
                            {withdrawing
                              ? "처리 중…"
                              : isOwner
                                ? "근무표 삭제 후 탈퇴"
                                : "근무표 나가기"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setWithdrawOpen(true)}
                        className="mt-2.5 h-9 rounded-xl bg-rose-600 px-3 text-xs font-semibold text-white transition active:scale-95"
                      >
                        계정 탈퇴
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <p className="px-1 text-[11px] leading-relaxed text-gray-400">
                설정은 이 기기에만 저장됩니다. 위쪽 월 총 근무시간은 항상
                표시됩니다.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 pt-1 text-[11px]">
                <a
                  href="/privacy"
                  className="font-semibold text-accent underline-offset-2 hover:underline"
                >
                  개인정보처리방침
                </a>
                <span className="text-gray-300 dark:text-white/20">·</span>
                <a
                  href="/terms"
                  className="font-semibold text-accent underline-offset-2 hover:underline"
                >
                  이용약관
                </a>
                <span className="text-gray-300 dark:text-white/20">·</span>
                <a
                  href="/data-deletion"
                  className="font-semibold text-accent underline-offset-2 hover:underline"
                >
                  데이터 삭제
                </a>
                <span className="text-gray-300 dark:text-white/20">·</span>
                <span className="text-gray-400">
                  {formatDesignVersionLabel()} · {formatReleaseVersionLabel()}
                </span>
              </div>
            </div>
          ) : loading ? (
            <p className="py-8 text-center text-sm text-gray-400">불러오는 중…</p>
          ) : error ? (
            <p className="rounded-2xl bg-rose-50 px-3.5 py-3 text-center text-sm leading-relaxed text-rose-600">
              {error}
            </p>
          ) : tab === "devices" ? (
            devices.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-400">
                아직 등록된 기기가 없어요.
              </p>
            ) : (
              devices.map((device) => {
                const isMe = device.device_id === myDeviceId;
                const isDeviceOwner = device.device_id === ownerDeviceId;
                const Icon = isPhoneLike(device.device_label)
                  ? Smartphone
                  : MonitorSmartphone;
                return (
                  <div
                    key={device.id}
                    className={`rounded-2xl border px-3.5 py-3 ${
                      isMe
                        ? "border-accent/25 bg-accent/5"
                        : "border-gray-100 bg-gray-50/80 dark:border-white/10 dark:bg-white/5"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                          isMe
                            ? "bg-accent/15 text-accent"
                            : "bg-white text-gray-500 shadow-sm dark:bg-white/10 dark:text-gray-300 dark:shadow-none"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                            {device.display_name || "이름 없음"}
                          </p>
                          {isMe ? (
                            <span className="shrink-0 rounded-full bg-accent/10 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                              나
                            </span>
                          ) : null}
                          {isDeviceOwner ? (
                            <span className="shrink-0 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                              소유자
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-gray-500">
                          {device.device_label}
                        </p>
                        <div className="mt-2 space-y-0.5 text-[11px] text-gray-400">
                          <p>
                            가입{" "}
                            {format(new Date(device.created_at), "yyyy.M.d HH:mm", {
                              locale: ko,
                            })}
                          </p>
                          <p>
                            최근 접속{" "}
                            {format(
                              new Date(device.last_seen_at),
                              "yyyy.M.d HH:mm",
                              { locale: ko },
                            )}
                          </p>
                        </div>
                        {isOwner && !isMe && !isDeviceOwner ? (
                          <button
                            type="button"
                            disabled={kickingId === device.id}
                            onClick={() => void kickDevice(device)}
                            className="mt-2 inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 transition active:scale-95 disabled:opacity-60 dark:bg-rose-500/15 dark:text-rose-300"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            {kickingId === device.id ? "내보내는 중…" : "내보내기"}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })
            )
          ) : null}
        </div>

        <div className="border-t border-gray-100 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] dark:border-white/10">
          <button
            type="button"
            onClick={requestClose}
            className="h-12 w-full rounded-2xl bg-gray-900 text-sm font-semibold text-white transition active:scale-[0.98] dark:bg-white dark:text-gray-900"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
    </>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`mb-[-1px] flex flex-1 items-center justify-center gap-1 border-b-2 px-1 py-2.5 text-[11px] font-semibold transition sm:gap-1.5 sm:px-2 sm:text-xs ${
        active
          ? "border-accent text-accent"
          : "border-transparent text-gray-400"
      }`}
    >
      {icon}
      <span className="truncate">{label}</span>
    </button>
  );
}
