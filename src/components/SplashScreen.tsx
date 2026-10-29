"use client";

import { useEffect, useState } from "react";
import { AppIcon } from "@/components/AppIcon";
import { APP_NAME, APP_TAGLINE } from "@/lib/legal";
import {
  getColorThemeVisual,
  getStoredColorTheme,
  type AppColorTheme,
} from "@/lib/agencyTheme";

interface SplashScreenProps {
  onDone: () => void;
  /** 최소 노출 시간 (ms) */
  durationMs?: number;
}

const COLOR_THEME_TAGLINES: Record<AppColorTheme, string> = {
  default: "SHIFT CALENDAR",
  fire: "FIRE RESCUE",
  police: "POLICE DUTY",
};

export function SplashScreen({
  onDone,
  durationMs = 1600,
}: SplashScreenProps) {
  const [hiding, setHiding] = useState(false);
  const [colorTheme] = useState<AppColorTheme>(() =>
    typeof window !== "undefined" ? getStoredColorTheme() : "default",
  );
  const [dark, setDark] = useState(false);
  const visual = getColorThemeVisual(colorTheme);
  const splashBg = dark ? visual.backgroundDark : visual.backgroundLight;

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    const hideTimer = window.setTimeout(() => setHiding(true), durationMs);
    const doneTimer = window.setTimeout(() => onDone(), durationMs + 380);
    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(doneTimer);
    };
  }, [durationMs, onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center transition-opacity duration-300 ${
        hiding ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{ backgroundColor: splashBg }}
    >
      <div className="animate-float px-6">
        <AppIcon
          priority
          className="mx-auto h-auto w-[200px] object-contain sm:w-[228px]"
        />
      </div>
      <p className="mt-6 animate-fade-in px-4 text-center text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
        {APP_NAME}
      </p>
      <p className="mt-2 text-sm font-medium text-gray-500 dark:text-gray-400">
        {APP_TAGLINE}
      </p>
      <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
        {COLOR_THEME_TAGLINES[colorTheme]}
      </p>
    </div>
  );
}
