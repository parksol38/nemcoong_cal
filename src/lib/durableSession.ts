/**
 * 달력 접속 정보 백업.
 *
 * 앱은 계정이 없고, 공유 코드·기기 ID·잠금 해제를 이 기기에 남겨 다음 실행을 이어 간다.
 * Android WebView의 localStorage는 프로세스 종료, 저장 공간 압박, 서비스워커 갱신 때
 * 비워질 수 있다. 그러면 기기 ID가 새로 만들어지고, 서버는 처음 보는 기기로 봐서
 * 공유 코드를 다시 묻는다.
 *
 * 그래서 같은 값을 쿠키(만료일 + 즉시 flush)와 Capacitor Preferences에도 둔다.
 * 복원이 끝나기 전에 새로 만든 ID로 백업을 덮어쓰지 않는다.
 */

const COOKIE_NAME = "sc_session";
const PREF_KEY = "sc_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 400;

export type SessionBackup = Record<string, string>;

/** localStorage와 백업을 합친다. 기기에 남은 값이 백업보다 우선이다. */
export function mergeSessionBackup(
  local: SessionBackup,
  backup: SessionBackup,
  keys: readonly string[],
): { next: SessionBackup; localWrites: SessionBackup } {
  const next = pickRestoredSession(local, backup, {}, keys, new Set());
  const localWrites: SessionBackup = {};
  for (const key of keys) {
    if (next[key] && next[key] !== local[key]) localWrites[key] = next[key];
  }
  return { next, localWrites };
}

/**
 * 복원 우선순위.
 * 이번 실행에서 백업이 비어 보여 새로 만든 값은, 쿠키나 네이티브에 남은 값보다 뒤로 둔다.
 */
export function pickRestoredSession(
  local: SessionBackup,
  cookie: SessionBackup,
  nativeBackup: SessionBackup,
  keys: readonly string[],
  minted: ReadonlySet<string>,
): SessionBackup {
  const next: SessionBackup = {};
  for (const key of keys) {
    if (!minted.has(key) && local[key]) {
      next[key] = local[key];
      continue;
    }
    if (cookie[key]) {
      next[key] = cookie[key];
      continue;
    }
    if (nativeBackup[key]) {
      next[key] = nativeBackup[key];
      continue;
    }
    if (local[key]) next[key] = local[key];
  }
  return next;
}

export function parseSessionCookie(cookieHeader: string): SessionBackup {
  const parts = cookieHeader.split(";").map((part) => part.trim());
  const row = parts.find((part) => part.startsWith(`${COOKIE_NAME}=`));
  if (!row) return {};
  return decodeSessionPayload(row.slice(COOKIE_NAME.length + 1));
}

export function encodeSessionCookie(data: SessionBackup, secure: boolean): string {
  const payload = encodeURIComponent(JSON.stringify(data));
  const secureAttr = secure ? "; Secure" : "";
  const expires = new Date(Date.now() + COOKIE_MAX_AGE * 1000).toUTCString();
  if (Object.keys(data).length === 0) {
    return `${COOKIE_NAME}=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Max-Age=0; SameSite=Lax${secureAttr}`;
  }
  // Max-Age만 있으면 Android WebView가 세션 쿠키로 보고, Capacitor가 시작 때마다 지운다.
  return `${COOKIE_NAME}=${payload}; Path=/; Expires=${expires}; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secureAttr}`;
}

function decodeSessionPayload(raw: string): SessionBackup {
  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as Record<string, unknown>;
    const out: SessionBackup = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "string" && value) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

function readCookieBackup(): SessionBackup {
  if (typeof document === "undefined") return {};
  return parseSessionCookie(document.cookie);
}

function cookiePayload(data: SessionBackup): string {
  return encodeURIComponent(JSON.stringify(data));
}

/** 이미 설치된 앱의 WebView도 CookieManager.flush()를 타게 한다. */
function flushAndroidCookie(cookieLine: string) {
  if (typeof window === "undefined") return;
  const native = (
    window as Window & {
      CapacitorCookiesAndroidInterface?: {
        setCookie?: (domain: string, action: string) => void;
      };
    }
  ).CapacitorCookiesAndroidInterface;
  if (!native?.setCookie) return;
  try {
    native.setCookie(location.origin, cookieLine);
  } catch {
    // 웹 브라우저에는 이 인터페이스가 없다
  }
}

function flushCapacitorCookie(data: SessionBackup) {
  if (typeof window === "undefined") return;
  void (async () => {
    try {
      const { Capacitor, CapacitorCookies } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) return;
      const url = location.origin;
      if (Object.keys(data).length === 0) {
        await CapacitorCookies.deleteCookie({ url, key: COOKIE_NAME });
        return;
      }
      await CapacitorCookies.setCookie({
        url,
        key: COOKIE_NAME,
        value: cookiePayload(data),
        path: "/",
        expires: new Date(Date.now() + COOKIE_MAX_AGE * 1000).toUTCString(),
      });
    } catch {
      // 쿠키 플러그인 호출 실패는 localStorage 기록과 별개로 무시
    }
  })();
}

function writeCookieBackup(data: SessionBackup) {
  if (typeof document === "undefined") return;
  const secure =
    typeof location !== "undefined" && location.protocol === "https:";
  const line = encodeSessionCookie(data, secure);
  document.cookie = line;
  flushAndroidCookie(line);
  flushCapacitorCookie(data);
}

function decodeNativeValue(value: string): SessionBackup {
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    const out: SessionBackup = {};
    for (const [key, item] of Object.entries(parsed)) {
      if (typeof item === "string" && item) out[key] = item;
    }
    return out;
  } catch {
    return {};
  }
}

async function readNativeBackupSafe(): Promise<SessionBackup> {
  if (typeof window === "undefined") return {};
  try {
    const { Capacitor } = await import("@capacitor/core");
    if (!Capacitor.isNativePlatform()) return {};
    const { Preferences } = await import("@capacitor/preferences");
    const { value } = await Preferences.get({ key: PREF_KEY });
    if (!value) return {};
    return decodeNativeValue(value);
  } catch {
    return {};
  }
}

let nativeWrite: Promise<void> = Promise.resolve();

function writeNativeBackup(data: SessionBackup) {
  if (typeof window === "undefined") return;
  const snapshot = JSON.stringify(data);
  const empty = Object.keys(data).length === 0;
  nativeWrite = nativeWrite
    .then(async () => {
      const { Capacitor } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) return;
      const { Preferences } = await import("@capacitor/preferences");
      if (empty) {
        await Preferences.remove({ key: PREF_KEY });
        return;
      }
      await Preferences.set({ key: PREF_KEY, value: snapshot });
    })
    .catch(() => {
      // 플러그인이 없는 기존 앱 빌드
    });
}

/** 앱이 백그라운드로 가기 전에 네이티브 저장을 끝낸다. */
export function flushDurableSession(): Promise<void> {
  return nativeWrite;
}

let sessionKeys: readonly string[] = [];
let cached: SessionBackup | null = null;
let hydrationDone = false;
let hydratePromise: Promise<void> | null = null;
/** 복원 전에 백업이 비어 보여서 이번에 새로 쓴 키 */
const mintedThisLoad = new Set<string>();

export function configureSessionKeys(keys: readonly string[]) {
  sessionKeys = keys;
}

function persistBackup(data: SessionBackup) {
  writeCookieBackup(data);
  writeNativeBackup(data);
}

function remember(data: SessionBackup) {
  cached = data;
  // 복원 전에 디스크 백업을 덮어쓰면, 남아 있던 기기 ID가 새 ID로 바뀐다.
  if (!hydrationDone) return;
  persistBackup(data);
}

function readLocalSession(): SessionBackup {
  const local: SessionBackup = {};
  if (typeof window === "undefined") return local;
  for (const key of sessionKeys) {
    try {
      const value = localStorage.getItem(key);
      if (value) local[key] = value;
    } catch {
      break;
    }
  }
  return local;
}

function applyLocalWrites(writes: SessionBackup) {
  if (typeof window === "undefined") return;
  for (const [key, value] of Object.entries(writes)) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // 용량 부족이어도 쿠키 백업은 유지
    }
  }
}

/** 쿠키에만 남은 값을 localStorage로 되돌린다. 이미 있는 값은 유지한다. */
function ensureCache(): SessionBackup {
  if (cached) return cached;
  const local = readLocalSession();
  const merged = mergeSessionBackup(local, readCookieBackup(), sessionKeys);
  applyLocalWrites(merged.localWrites);
  cached = merged.next;
  return cached;
}

function restoreFromCookie(): void {
  const local = readLocalSession();
  const cookie = readCookieBackup();
  const next = pickRestoredSession(local, cookie, {}, sessionKeys, mintedThisLoad);
  const localWrites: SessionBackup = {};
  for (const key of sessionKeys) {
    if (next[key] && next[key] !== local[key]) localWrites[key] = next[key];
  }
  applyLocalWrites(localWrites);
  cached = next;
}

async function hydrateNow(): Promise<void> {
  let restoredOk = false;
  try {
    // 네이티브 저장소를 기다리지 않고, 쿠키에 남은 접속 정보부터 되돌린다.
    restoreFromCookie();
    const nativeBackup = await readNativeBackupSafe();
    const local = readLocalSession();
    const cookie = readCookieBackup();
    const next = pickRestoredSession(
      local,
      cookie,
      nativeBackup,
      sessionKeys,
      mintedThisLoad,
    );
    const localWrites: SessionBackup = {};
    for (const key of sessionKeys) {
      if (next[key] && next[key] !== local[key]) localWrites[key] = next[key];
      if (!next[key] && mintedThisLoad.has(key)) {
        try {
          localStorage.removeItem(key);
        } catch {
          // 무시
        }
      }
    }
    mintedThisLoad.clear();
    applyLocalWrites(localWrites);
    cached = next;
    restoredOk = true;
  } finally {
    hydrationDone = true;
    if (restoredOk && cached && Object.keys(cached).length > 0) {
      persistBackup(cached);
    }
  }
}

/** 쿠키를 먼저 맞춘 뒤, 네이티브 저장소에만 남은 값을 채운다. */
export function hydrateDurableSession(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!hydratePromise) hydratePromise = hydrateNow();
  return hydratePromise;
}

function markMintedIfNew(key: string, prior: string | undefined, value: string | null) {
  if (hydrationDone || value == null || prior) return;
  mintedThisLoad.add(key);
}

export function readDurableValue(key: string): string | null {
  return ensureCache()[key] ?? null;
}

export function writeDurableValue(key: string, value: string | null) {
  if (typeof window === "undefined") return;

  const prior = ensureCache()[key];
  markMintedIfNew(key, prior, value);

  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // localStorage가 막혀 있어도 쿠키에는 남긴다
  }

  const next: SessionBackup = { ...ensureCache() };
  if (value == null) delete next[key];
  else next[key] = value;
  remember(next);
}

export function writeDurableValues(
  updates: SessionBackup,
  removals: readonly string[],
) {
  if (typeof window === "undefined") return;
  const prior = ensureCache();
  for (const key of Object.keys(updates)) {
    markMintedIfNew(key, prior[key], updates[key]);
  }

  const next: SessionBackup = { ...prior };

  for (const key of removals) {
    delete next[key];
    try {
      localStorage.removeItem(key);
    } catch {
      // 무시
    }
  }
  for (const [key, value] of Object.entries(updates)) {
    next[key] = value;
    try {
      localStorage.setItem(key, value);
    } catch {
      // 무시
    }
  }
  remember(next);
}

function installFlushHooks() {
  if (typeof window === "undefined") return;
  const flush = () => {
    void flushDurableSession();
  };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}

installFlushHooks();
