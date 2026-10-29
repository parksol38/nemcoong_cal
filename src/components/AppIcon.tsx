import { APP_ICON_SRC } from "@/lib/appIcon";
import { APP_NAME } from "@/lib/legal";

type AppIconProps = {
  className?: string;
  /** LCP·스플래시 등 첫 화면 아이콘 */
  priority?: boolean;
};

/** 오늘도 출동 앱 아이콘 — Next/Image 대신 img (투명 PNG 안정) */
export function AppIcon({ className, priority }: AppIconProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={APP_ICON_SRC}
      alt={APP_NAME}
      width={1024}
      height={1024}
      className={`select-none ${className ?? ""}`}
      draggable={false}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : "auto"}
    />
  );
}
