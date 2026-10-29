import { APP_ICON_SRC } from "@/lib/appIcon";
import {
  DEFAULT_SHIFT_COLORS,
  getShiftColors,
  storeShiftColors,
  type ShiftColors,
} from "./types";

/** UI 직군 (경찰 / 소방 / 일반) — 교대유형·헤더 라벨용 */
export type AgencyTheme = "police" | "fire" | "general";

/** 앱 색상 테마 (설정에서 선택) */
export type AppColorTheme = "default" | "fire" | "police";

export const AGENCY_LABELS: Record<AgencyTheme, string> = {
  police: "경찰",
  fire: "소방",
  general: "일반",
};

export const AGENCY_TAGLINES: Record<AgencyTheme, string> = {
  police: "경찰 교대 일정 · 전문 근무표",
  fire: "소방 교대 일정 · 전문 근무표",
  general: "공장·병원·물류 등 일반 교대 근무표",
};

export const AGENCY_OPTIONS: {
  id: AgencyTheme;
  label: string;
  hint: string;
}[] = [
  { id: "police", label: "경찰", hint: "지구대·경찰서" },
  { id: "fire", label: "소방", hint: "소방서 당비휴" },
  { id: "general", label: "일반", hint: "공장·병원·물류" },
];

export const COLOR_THEME_LABELS: Record<AppColorTheme, string> = {
  default: "기본",
  fire: "소방",
  police: "경찰",
};

export const COLOR_THEME_HINTS: Record<AppColorTheme, string> = {
  default: "회색 배경 · 원래 근무색",
  fire: "주황 배경 · 소방 근무색",
  police: "남색 배경 · 경찰 근무색",
};

export type ThemeShiftColors = {
  day: string;
  night: string;
  overnight: string;
  rest: string;
  off: string;
};

export type ColorThemeVisual = {
  accent: string;
  accentStrong: string;
  accentSoft: string;
  heroFrom: string;
  heroVia: string;
  heroTo: string;
  headerLight: string;
  headerDark: string;
  backgroundLight: string;
  backgroundDark: string;
  surfaceLight: string;
  surfaceDark: string;
  statusBarLight: string;
  statusBarDark: string;
  splashImage: string;
  shiftColors: ThemeShiftColors;
};

/** 기본 · 소방(주황) · 경찰(남색) 색상 팔레트 */
export const COLOR_THEME_VISUALS: Record<AppColorTheme, ColorThemeVisual> = {
  default: {
    accent: "#007aff",
    accentStrong: "#0051d5",
    accentSoft: "#e5f1ff",
    heroFrom: "#374151",
    heroVia: "#4b5563",
    heroTo: "#1f2937",
    headerLight: "rgba(242, 242, 247, 0.92)",
    headerDark: "rgba(11, 15, 20, 0.92)",
    backgroundLight: "#f2f2f7",
    backgroundDark: "#0b0f14",
    surfaceLight: "#ffffff",
    surfaceDark: "#161b22",
    statusBarLight: "#f2f2f7",
    statusBarDark: "#0b0f14",
    splashImage: APP_ICON_SRC,
    shiftColors: {
      day: "#F97316",
      night: "#1B3A5F",
      overnight: "#0F2744",
      rest: "#9CA3AF",
      off: "#CBD5E1",
    },
  },
  fire: {
    accent: "#ea580c",
    accentStrong: "#c2410c",
    accentSoft: "#ffedd5",
    heroFrom: "#431407",
    heroVia: "#9a3412",
    heroTo: "#7c2d12",
    headerLight: "rgba(255, 247, 237, 0.92)",
    headerDark: "rgba(28, 15, 8, 0.92)",
    backgroundLight: "#fff7ed",
    backgroundDark: "#1c0f08",
    surfaceLight: "#fffbf5",
    surfaceDark: "#24160e",
    statusBarLight: "#fff7ed",
    statusBarDark: "#1c0f08",
    splashImage: APP_ICON_SRC,
    shiftColors: {
      day: "#F97316",
      night: "#EA580C",
      overnight: "#C2410C",
      rest: "#A8A29E",
      off: "#D6D3D1",
    },
  },
  police: {
    accent: "#2563eb",
    accentStrong: "#1d4ed8",
    accentSoft: "#dbeafe",
    heroFrom: "#0c1f3d",
    heroVia: "#1e3a8a",
    heroTo: "#172554",
    headerLight: "rgba(239, 246, 255, 0.92)",
    headerDark: "rgba(11, 18, 32, 0.92)",
    backgroundLight: "#eff6ff",
    backgroundDark: "#0b1220",
    surfaceLight: "#f8fbff",
    surfaceDark: "#111827",
    statusBarLight: "#eff6ff",
    statusBarDark: "#0b1220",
    splashImage: APP_ICON_SRC,
    shiftColors: {
      day: "#3B82F6",
      night: "#1E40AF",
      overnight: "#1E3A8A",
      rest: "#64748B",
      off: "#94A3B8",
    },
  },
};

const STORAGE_AGENCY = "shift-calendar-agency";
const STORAGE_COLOR_THEME = "shift-calendar-color-theme";

export function isAgencyTheme(value: unknown): value is AgencyTheme {
  return value === "police" || value === "fire" || value === "general";
}

export function isAppColorTheme(value: unknown): value is AppColorTheme {
  return value === "default" || value === "fire" || value === "police";
}

/** 교대 패턴 ID로 직군 추정 (레거시 달력용) */
export function inferAgencyFromPattern(patternId?: string | null): AgencyTheme {
  const id = (patternId ?? "").trim().toLowerCase();
  if (id.startsWith("fire_") || id.includes("소방")) return "fire";
  if (id.startsWith("general_") || id.includes("일반")) return "general";
  if (id.startsWith("police_") || id.includes("경찰")) return "police";
  return "police";
}

/** DB/세션 값 정규화 */
export function resolveAgencyTheme(input?: string | null): AgencyTheme {
  return isAgencyTheme(input) ? input : inferAgencyFromPattern(input);
}

export function getStoredAgencyTheme(): AgencyTheme | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(STORAGE_AGENCY);
  return isAgencyTheme(raw) ? raw : null;
}

/** 직군(급여·마스코트)만 저장 — 색상 테마와 분리 */
export function storeAgencyTheme(agency: AgencyTheme) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_AGENCY, agency);
}

export function clearStoredAgencyTheme() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(STORAGE_AGENCY);
}

export function getStoredColorTheme(): AppColorTheme {
  if (typeof window === "undefined") return "default";
  const raw = localStorage.getItem(STORAGE_COLOR_THEME);
  return isAppColorTheme(raw) ? raw : "default";
}

export function storeColorTheme(theme: AppColorTheme) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_COLOR_THEME, theme);
  applyColorTheme(theme);
}

export function getColorThemeVisual(theme: AppColorTheme): ColorThemeVisual {
  return COLOR_THEME_VISUALS[theme];
}

/** 경찰·소방 테마 전용 근무 색 (기본 테마는 설정/기본색 유지) */
export function getThemeShiftColors(theme: AppColorTheme): ThemeShiftColors {
  return { ...COLOR_THEME_VISUALS[theme].shiftColors };
}

export function shouldApplyThemeShiftColors(theme: AppColorTheme) {
  return theme !== "default";
}

function normalizeShiftHex(hex: string): string {
  return hex.trim().toUpperCase();
}

function shiftColorsEqual(
  a: ShiftColors,
  b: ThemeShiftColors | ShiftColors,
): boolean {
  return (
    normalizeShiftHex(a.day) === normalizeShiftHex(b.day) &&
    normalizeShiftHex(a.night) === normalizeShiftHex(b.night) &&
    normalizeShiftHex(a.overnight) === normalizeShiftHex(b.overnight) &&
    normalizeShiftHex(a.rest) === normalizeShiftHex(b.rest) &&
    normalizeShiftHex(a.off) === normalizeShiftHex(b.off)
  );
}

/** 기본 테마에서 경찰/소방 테마로 덮인 근무색이면 원래 팔레트로 복원 */
export function reconcileShiftColorsForTheme(
  colorTheme: AppColorTheme,
  stored: ShiftColors = getShiftColors(),
): ShiftColors {
  if (colorTheme !== "default") return stored;

  const police = getThemeShiftColors("police");
  const fire = getThemeShiftColors("fire");
  if (
    shiftColorsEqual(stored, police) ||
    shiftColorsEqual(stored, fire)
  ) {
    const restored = { ...DEFAULT_SHIFT_COLORS };
    storeShiftColors(restored);
    return restored;
  }
  return stored;
}

function clearThemeShiftCssVars() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.style.removeProperty("--shift-day");
  root.style.removeProperty("--shift-night");
  root.style.removeProperty("--shift-overnight");
}

function applyThemeShiftCssVars(theme: AppColorTheme) {
  if (typeof document === "undefined") return;
  if (theme === "default") {
    clearThemeShiftCssVars();
    return;
  }
  const shifts = getThemeShiftColors(theme);
  const root = document.documentElement;
  root.style.setProperty("--shift-day", shifts.day);
  root.style.setProperty("--shift-night", shifts.night);
  root.style.setProperty("--shift-overnight", shifts.overnight);
}

/** html[data-color-theme] + CSS 변수 적용 */
export function applyColorTheme(theme: AppColorTheme) {
  if (typeof document === "undefined") return;
  const visual = COLOR_THEME_VISUALS[theme];
  const root = document.documentElement;
  root.dataset.colorTheme = theme;
  root.style.setProperty("--accent", visual.accent);
  root.style.setProperty("--accent-strong", visual.accentStrong);
  root.style.setProperty("--accent-soft", visual.accentSoft);
  root.style.setProperty("--hero-from", visual.heroFrom);
  root.style.setProperty("--hero-via", visual.heroVia);
  root.style.setProperty("--hero-to", visual.heroTo);
  applyThemeShiftCssVars(theme);
  syncColorThemeVariables(theme);
  if (theme === "default") {
    reconcileShiftColorsForTheme("default");
  }
}

/** 밝기(다크모드)에 맞춰 배경·헤더·상태바 색 재동기화 */
export function syncColorThemeVariables(theme?: AppColorTheme) {
  if (typeof document === "undefined") return;
  const resolved = theme ?? getStoredColorTheme();
  const visual = COLOR_THEME_VISUALS[resolved];
  const dark = document.documentElement.classList.contains("dark");
  const root = document.documentElement;
  root.style.setProperty(
    "--background",
    dark ? visual.backgroundDark : visual.backgroundLight,
  );
  root.style.setProperty(
    "--header-surface",
    dark ? visual.headerDark : visual.headerLight,
  );
  root.style.setProperty(
    "--surface",
    dark ? visual.surfaceDark : visual.surfaceLight,
  );
  syncColorThemeMeta(resolved);
}

/** 상태바(theme-color meta) 동기화 */
export function syncColorThemeMeta(theme?: AppColorTheme) {
  if (typeof document === "undefined") return;
  const resolved = theme ?? getStoredColorTheme();
  const visual = COLOR_THEME_VISUALS[resolved];
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const dark = document.documentElement.classList.contains("dark");
  meta.setAttribute(
    "content",
    dark ? visual.statusBarDark : visual.statusBarLight,
  );
}

/** @deprecated 색상은 getColorThemeVisual 사용 */
export function applyAgencyTheme(agency: AgencyTheme) {
  storeAgencyTheme(agency);
}

/** @deprecated */
export function getAgencyVisual(agency: AgencyTheme) {
  if (agency === "fire") return getColorThemeVisual("fire");
  if (agency === "police") return getColorThemeVisual("police");
  return getColorThemeVisual("default");
}
