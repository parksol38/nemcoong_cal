"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { LockScreen } from "@/components/LockScreen";
import { MonthCalendar } from "@/components/MonthCalendar";
import { NicknameSetup } from "@/components/NicknameSetup";
import { Onboarding } from "@/components/Onboarding";
import { SplashScreen } from "@/components/SplashScreen";
import { AppIcon } from "@/components/AppIcon";
import { AgencyThemeProvider } from "@/components/AgencyThemeProvider";
import {
  inferAgencyFromPattern,
  isAgencyTheme,
  storeAgencyTheme,
  type AgencyTheme,
} from "@/lib/agencyTheme";
import { APP_NAME, APP_TAGLINE } from "@/lib/legal";
import { SPLASH_ICON_CLASS } from "@/lib/appIcon";
import {
  ensureCalendarOwner,
  fetchCalendarById,
  fetchCalendarLockInfo,
  isCalendarDeviceMember,
  registerCalendarDevice,
} from "@/lib/api";
import { DEFAULT_SHIFT_PATTERN, getShiftPattern } from "@/lib/shiftPatterns";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  clearAccountLocalData,
  clearCalendarSession,
  getOrCreateDeviceId,
  getStoredCalendarId,
  getStoredDisplayName,
  getStoredShareCode,
  hydrateDurableSession,
  isDeviceUnlocked,
  markCalendarJoined,
  wasCalendarJoined,
} from "@/lib/types";

const BOOT_TIMEOUT_MS = 15000;
const BOOT_OFFLINE_MESSAGE =
  "연결이 불안정해요. 근무표는 이 기기에 그대로 있으니 다시 시도해 주세요.";

/** 예전에 env로 고정했던 달력 (코드로 다시 참여 가능) */
const LEGACY_CALENDAR = {
  id: process.env.NEXT_PUBLIC_CALENDAR_ID ?? "4f249c62-27c1-46e0-b632-e978905f204e",
  shareCode: process.env.NEXT_PUBLIC_CALENDAR_SHARE_CODE ?? "M3CA64",
  name: APP_NAME,
};

type SessionInfo = {
  calendarId: string;
  shareCode: string;
  calendarName: string;
  shiftPattern: string;
  agency: AgencyTheme;
  ownerDeviceId: string | null;
};

export default function HomePage() {
  const [ready, setReady] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [showSplash, setShowSplash] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [lockPassword, setLockPassword] = useState<string | null>(null);
  const [passwordVersion, setPasswordVersion] = useState(1);
  const [loadingLock, setLoadingLock] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootAttempt, setBootAttempt] = useState(0);

  const bootWithCalendar = useCallback(
    async (
      calendarId: string,
      shareCode: string,
      isActive: () => boolean,
    ) => {
      const deviceId = getOrCreateDeviceId();
      const name = getStoredDisplayName().trim();

      let calendar = await fetchCalendarById(calendarId);
      if (!isActive()) return;
      if (!calendar) {
        // 서버가 달력이 없다고 확인한 경우에만 접속 정보를 지운다.
        clearCalendarSession();
        setNeedsOnboarding(true);
        setSession(null);
        setBootError(null);
        setLoadingLock(false);
        return;
      }

      if (deviceId) {
        try {
          calendar =
            (await ensureCalendarOwner(calendarId, deviceId)) ?? calendar;
        } catch (e) {
          console.warn("[owner] ensure failed", e);
        }

        try {
          const member = await isCalendarDeviceMember(calendarId, deviceId);
          if (!isActive()) return;
          // 멤버 행이 없다고 접속 정보를 지우지 않는다.
          // 기기 ID가 한 번 바뀌거나 등록이 누락돼도 공유 코드를 다시 묻게 되기 때문이다.
          if (!member && name) {
            try {
              await registerCalendarDevice({
                calendarId,
                displayName: name,
              });
            } catch (e) {
              console.warn("[member] register failed", e);
            }
          }
        } catch (e) {
          console.warn("[member] check failed", e);
        }
      }

      const lock = await fetchCalendarLockInfo(calendarId);
      if (!isActive()) return;
      const version = lock?.password_version ?? 1;
      const password = lock?.app_password ?? null;
      const ok = isDeviceUnlocked(version);

      const agency: AgencyTheme = isAgencyTheme(calendar.agency)
        ? calendar.agency
        : inferAgencyFromPattern(calendar.shift_pattern);
      storeAgencyTheme(agency);

      if (!isActive()) return;
      setSession({
        calendarId: calendar.id,
        shareCode: calendar.share_code || shareCode,
        calendarName: calendar.name || LEGACY_CALENDAR.name,
        shiftPattern: calendar.shift_pattern ?? DEFAULT_SHIFT_PATTERN,
        agency,
        ownerDeviceId: calendar.owner_device_id ?? null,
      });
      setLockPassword(password);
      setPasswordVersion(version);
      setUnlocked(ok);
      setDisplayName(name);
      setShowSplash(ok && Boolean(name));
      setNeedsOnboarding(false);
      setBootError(null);
      setLoadingLock(false);
    },
    [],
  );

  useEffect(() => {
    setConfigured(isSupabaseConfigured());
    let cancelled = false;
    const isActive = () => !cancelled;

    (async () => {
      if (!isSupabaseConfigured()) {
        if (!cancelled) {
          setLoadingLock(false);
          setReady(true);
        }
        return;
      }

      let finished = false;
      const timer = window.setTimeout(() => {
        if (!isActive() || finished) return;
        setBootError(BOOT_OFFLINE_MESSAGE);
        setNeedsOnboarding(false);
        setLoadingLock(false);
        setReady(true);
      }, BOOT_TIMEOUT_MS);

      try {
        await hydrateDurableSession();
        if (!isActive()) return;

        let calendarId = getStoredCalendarId();
        let shareCode = getStoredShareCode();

        // 자동 이관된 레거시 세션은 온보딩으로 되돌림 (생성/코드 참여를 먼저 고르게)
        if (
          calendarId === LEGACY_CALENDAR.id &&
          !wasCalendarJoined()
        ) {
          clearCalendarSession();
          calendarId = null;
          shareCode = null;
        }

        if (!calendarId) {
          if (!isActive()) return;
          setNeedsOnboarding(true);
          setBootError(null);
          setLoadingLock(false);
          setReady(true);
          return;
        }

        await bootWithCalendar(calendarId, shareCode ?? "", isActive);
        if (!isActive()) return;
        finished = true;
        setBootError(null);
      } catch (e) {
        console.warn("[boot] failed", e);
        if (!isActive()) return;
        finished = true;
        // 네트워크 실패로 접속 정보를 지우지 않는다.
        setNeedsOnboarding(false);
        setBootError(BOOT_OFFLINE_MESSAGE);
        setLoadingLock(false);
      } finally {
        window.clearTimeout(timer);
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bootWithCalendar, bootAttempt]);

  const retryBoot = useCallback(() => {
    setBootError(null);
    setReady(false);
    setLoadingLock(true);
    setBootAttempt((attempt) => attempt + 1);
  }, []);

  const finishSplash = useCallback(() => setShowSplash(false), []);

  const handleUnlocked = useCallback(() => {
    setUnlocked(true);
    const name = getStoredDisplayName().trim();
    if (name) {
      setDisplayName(name);
      setShowSplash(true);
    }
  }, []);

  const handleNicknameDone = useCallback(
    (name: string) => {
      setDisplayName(name);
      if (session) {
        void registerCalendarDevice({
          calendarId: session.calendarId,
          displayName: name,
        }).catch((e) => console.warn(e));
      }
      setShowSplash(true);
    },
    [session],
  );

  const handleOnboarded = useCallback(
    (info: {
      calendarId: string;
      shareCode: string;
      calendarName: string;
      displayName: string;
      shiftPattern: string;
      agency: AgencyTheme;
      ownerDeviceId: string | null;
      appPassword: string;
      passwordVersion: number;
    }) => {
      markCalendarJoined();
      storeAgencyTheme(info.agency);
      setSession({
        calendarId: info.calendarId,
        shareCode: info.shareCode,
        calendarName: info.calendarName,
        shiftPattern: info.shiftPattern,
        agency: info.agency,
        ownerDeviceId: info.ownerDeviceId,
      });
      setDisplayName(info.displayName);
      setLockPassword(info.appPassword || null);
      setPasswordVersion(info.passwordVersion);
      setUnlocked(true);
      setNeedsOnboarding(false);
      setShowSplash(true);
      setLoadingLock(false);
    },
    [],
  );

  const handlePasswordChanged = useCallback(
    (next: { app_password: string; password_version: number }) => {
      setLockPassword(next.app_password);
      setPasswordVersion(next.password_version);
    },
    [],
  );

  const handleKickedToOnboarding = useCallback(() => {
    clearAccountLocalData();
    setDisplayName("");
    setSession(null);
    setUnlocked(false);
    setNeedsOnboarding(true);
    setShowSplash(false);
    setLockPassword(null);
  }, []);

  const handleShiftPatternChange = useCallback((next: string) => {
    setSession((prev) => {
      if (!prev) return prev;
      const patternAgency = getShiftPattern(next).agency;
      return {
        ...prev,
        shiftPattern: next,
        agency:
          patternAgency === "both" ? prev.agency : patternAgency,
      };
    });
  }, []);

  const handleCalendarAgencyChange = useCallback((next: AgencyTheme) => {
    setSession((prev) => (prev ? { ...prev, agency: next } : prev));
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-background">
        <div className="animate-float px-6">
          <AppIcon priority className={SPLASH_ICON_CLASS} />
        </div>
        <p className="mt-6 px-4 text-center text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
          {APP_NAME}
        </p>
        <p className="mt-2 text-sm font-medium text-gray-500 dark:text-gray-400">
          {APP_TAGLINE}
        </p>
        <p className="mt-3 text-xs text-gray-400">불러오는 중…</p>
      </div>
    );
  }

  if (!configured) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F2F2F7] px-6 dark:bg-[#0B0F14]">
        <div className="max-w-md rounded-3xl bg-white p-6 text-center shadow-xl dark:bg-[#161B22]">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
          <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">
            환경변수 설정 필요
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-gray-500 dark:text-gray-400">
            <code className="rounded bg-gray-100 px-1.5 py-0.5 text-xs dark:bg-white/10">
              .env.local
            </code>
            에 Supabase URL과 Anon Key를 넣은 뒤 개발 서버를 다시 시작해 주세요.
          </p>
        </div>
      </div>
    );
  }

  const sessionAgency = session?.agency;

  if (bootError && !session) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-6">
        <AppIcon priority className={SPLASH_ICON_CLASS} />
        <p className="mt-6 text-center text-lg font-bold text-gray-900 dark:text-gray-100">
          다시 연결해 주세요
        </p>
        <p className="mt-2 max-w-xs text-center text-sm leading-relaxed text-gray-500 dark:text-gray-400">
          {bootError}
        </p>
        <button
          type="button"
          onClick={retryBoot}
          className="mt-6 h-11 rounded-2xl bg-[var(--accent)] px-5 text-sm font-semibold text-white"
        >
          다시 시도
        </button>
      </div>
    );
  }

  if (needsOnboarding || !session) {
    return (
      <AgencyThemeProvider shiftPattern={session?.shiftPattern}>
        <Onboarding onJoined={handleOnboarded} />
      </AgencyThemeProvider>
    );
  }

  if (!unlocked) {
    return (
      <AgencyThemeProvider agency={sessionAgency} shiftPattern={session.shiftPattern}>
        <LockScreen
          onUnlocked={handleUnlocked}
          expectedPassword={lockPassword}
          passwordVersion={passwordVersion}
          loadingLock={loadingLock}
        />
      </AgencyThemeProvider>
    );
  }

  if (!displayName) {
    return (
      <AgencyThemeProvider agency={sessionAgency} shiftPattern={session.shiftPattern}>
        <NicknameSetup onDone={handleNicknameDone} />
      </AgencyThemeProvider>
    );
  }

  if (showSplash) {
    return (
      <AgencyThemeProvider agency={sessionAgency} shiftPattern={session.shiftPattern}>
        <SplashScreen onDone={finishSplash} />
      </AgencyThemeProvider>
    );
  }

  return (
    <AgencyThemeProvider agency={sessionAgency} shiftPattern={session.shiftPattern}>
      <MonthCalendar
      calendarId={session.calendarId}
      calendarName={session.calendarName}
      shareCode={session.shareCode}
      displayName={displayName}
      shiftPattern={session.shiftPattern}
      ownerDeviceId={session.ownerDeviceId}
      appPassword={lockPassword ?? ""}
      passwordVersion={passwordVersion}
      onPasswordChanged={handlePasswordChanged}
      onSessionInvalid={handleKickedToOnboarding}
      onShiftPatternChange={handleShiftPatternChange}
      onAgencyChange={handleCalendarAgencyChange}
    />
    </AgencyThemeProvider>
  );
}
