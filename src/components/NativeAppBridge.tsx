"use client";

import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { useTheme } from "@/components/ThemeProvider";
import { flushDurableSession } from "@/lib/durableSession";

/**
 * Capacitor(Android/iOS) WebView 브리지.
 * 앱에서는 서비스워커를 끄고, 브라우저에서만 PWA를 등록합니다.
 */
function releaseNativeWebStorage() {
  if (!("serviceWorker" in navigator)) return;
  void navigator.serviceWorker.getRegistrations().then((regs) => {
    for (const reg of regs) void reg.unregister();
  });
  if (typeof caches === "undefined") return;
  void caches.keys().then((keys) => {
    for (const key of keys) void caches.delete(key);
  });
}

export function NativeAppBridge() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const native = Capacitor.isNativePlatform();
    if (native) {
      // 원격 페이지를 여는 WebView에서 서비스워커 캐시가 쌓이면 접속 정보가 지워진다.
      releaseNativeWebStorage();
      return;
    }
    const workbox = (
      window as Window & { workbox?: { register: () => Promise<unknown> } }
    ).workbox;
    if (workbox) void workbox.register().catch(() => {});
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let removeBack: (() => void) | undefined;
    let cancelled = false;

    void (async () => {
      const { App } = await import("@capacitor/app");
      if (cancelled) return;

      // Android 뒤로가기: 히스토리가 있으면 뒤로, 없으면 앱 종료
      const handle = await App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack || window.history.length > 1) {
          window.history.back();
        } else {
          void App.exitApp();
        }
      });
      const stateHandle = await App.addListener("appStateChange", ({ isActive }) => {
        if (!isActive) void flushDurableSession();
      });

      removeBack = () => {
        void handle.remove();
        void stateHandle.remove();
      };

      try {
        const { StatusBar } = await import("@capacitor/status-bar");
        await StatusBar.setOverlaysWebView({ overlay: false });
      } catch {
        // 일부 환경에서 미지원일 수 있음
      }

      // 웹 스플래시가 같은 크기로 그려진 뒤 네이티브 스플래시를 닫아 크기 점프를 막음
      try {
        const { SplashScreen } = await import("@capacitor/splash-screen");
        window.setTimeout(() => {
          void SplashScreen.hide({ fadeOutDuration: 180 });
        }, 280);
      } catch {
        // 웹/미지원 무시
      }
    })();

    return () => {
      cancelled = true;
      removeBack?.();
    };
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    void (async () => {
      try {
        const { StatusBar, Style } = await import("@capacitor/status-bar");
        const dark = resolvedTheme === "dark";
        await StatusBar.setStyle({ style: dark ? Style.Light : Style.Dark });
        await StatusBar.setBackgroundColor({
          color: dark ? "#0B0F14" : "#F2F2F7",
        });
      } catch {
        // 웹/미지원 무시
      }
    })();
  }, [resolvedTheme]);

  return null;
}
