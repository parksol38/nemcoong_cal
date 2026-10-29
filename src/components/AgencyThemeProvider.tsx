"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  applyColorTheme,
  getStoredAgencyTheme,
  getStoredColorTheme,
  inferAgencyFromPattern,
  isAgencyTheme,
  reconcileShiftColorsForTheme,
  storeAgencyTheme,
  storeColorTheme,
  type AgencyTheme,
  type AppColorTheme,
} from "@/lib/agencyTheme";

interface AgencyThemeContextValue {
  /** 급여·마스코트용 직군 */
  agency: AgencyTheme;
  setAgency: (agency: AgencyTheme) => void;
  /** 설정에서 고르는 앱 색상 테마 */
  colorTheme: AppColorTheme;
  setColorTheme: (theme: AppColorTheme) => void;
}

const AgencyThemeContext = createContext<AgencyThemeContextValue | null>(null);

export function AgencyThemeProvider({
  agency: agencyProp,
  shiftPattern,
  children,
}: {
  agency?: AgencyTheme | null;
  shiftPattern?: string | null;
  children: ReactNode;
}) {
  const [agency, setAgencyState] = useState<AgencyTheme>(() => {
    if (isAgencyTheme(agencyProp)) return agencyProp;
    return inferAgencyFromPattern(shiftPattern);
  });
  const [colorTheme, setColorThemeState] = useState<AppColorTheme>("default");

  useEffect(() => {
    if (isAgencyTheme(agencyProp)) {
      setAgencyState(agencyProp);
      storeAgencyTheme(agencyProp);
    } else {
      const storedAgency = getStoredAgencyTheme();
      if (storedAgency) setAgencyState(storedAgency);
      else setAgencyState(inferAgencyFromPattern(shiftPattern));
    }

    const storedColor = getStoredColorTheme();
    setColorThemeState(storedColor);
    applyColorTheme(storedColor);
    if (storedColor === "default") {
      reconcileShiftColorsForTheme("default");
    }
  }, [agencyProp, shiftPattern]);

  const setAgency = (next: AgencyTheme) => {
    setAgencyState(next);
    storeAgencyTheme(next);
  };

  const setColorTheme = (next: AppColorTheme) => {
    setColorThemeState(next);
    storeColorTheme(next);
  };

  const value = useMemo(
    () => ({ agency, setAgency, colorTheme, setColorTheme }),
    [agency, colorTheme],
  );

  return (
    <AgencyThemeContext.Provider value={value}>
      {children}
    </AgencyThemeContext.Provider>
  );
}

export function useAgencyTheme() {
  const ctx = useContext(AgencyThemeContext);
  if (!ctx) {
    throw new Error("useAgencyTheme는 AgencyThemeProvider 안에서만 사용할 수 있어요.");
  }
  return ctx;
}

/** Provider 없이도 배지·gradient 등 읽기 */
export function useAgencyVisual(agency?: AgencyTheme) {
  const ctx = useContext(AgencyThemeContext);
  const resolved = agency ?? ctx?.agency ?? "police";
  return { agency: resolved };
}
