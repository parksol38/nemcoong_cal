/** Supabase 등에서 던진 오류를 화면에 보여줄 문구로 바꿉니다. */
export function formatUnknownError(
  err: unknown,
  fallback = "오류가 발생했습니다.",
): string {
  if (!err) return fallback;
  if (typeof err === "string") {
    const trimmed = err.trim();
    if (!trimmed || trimmed === "[object Object]") return fallback;
    return trimmed;
  }
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  if (typeof err === "object") {
    const o = err as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };
    const parts = [o.message, o.details, o.hint]
      .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
      .map((v) => v.trim());
    if (parts.length > 0) return parts.join(" · ");
    if (typeof o.code === "string" && o.code.trim()) {
      return `오류 코드: ${o.code.trim()}`;
    }
  }
  return fallback;
}

export function errorMentions(err: unknown, ...needles: string[]): boolean {
  const msg = formatUnknownError(err);
  return needles.some((n) => msg.toLowerCase().includes(n.toLowerCase()));
}
