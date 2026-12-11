import type { Metadata, Viewport } from "next";
import { Noto_Sans_KR } from "next/font/google";
import { ThemeProvider } from "@/components/ThemeProvider";
import { NativeAppBridge } from "@/components/NativeAppBridge";
import { APP_NAME, APP_SHORT_NAME, APP_TAGLINE } from "@/lib/legal";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE,
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_SHORT_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F2F2F7" },
    { media: "(prefers-color-scheme: dark)", color: "#0B0F14" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

/** 첫 페인트 전 테마 적용 (깜빡임 방지) */
const themeBootScript = `(function(){try{var CT={default:{a:'#007aff',as:'#0051d5',aso:'#e5f1ff',hf:'#374151',hv:'#4b5563',ht:'#1f2937',bl:'#f2f2f7',bd:'#0b0f14',hl:'rgba(242,242,247,0.92)',hd:'rgba(11,15,20,0.92)',sl:'#f2f2f7',sd:'#0b0f14'},fire:{a:'#ea580c',as:'#c2410c',aso:'#ffedd5',hf:'#431407',hv:'#9a3412',ht:'#7c2d12',bl:'#fff7ed',bd:'#1c0f08',hl:'rgba(255,247,237,0.92)',hd:'rgba(28,15,8,0.92)',sl:'#fff7ed',sd:'#1c0f08'},police:{a:'#2563eb',as:'#1d4ed8',aso:'#dbeafe',hf:'#0c1f3d',hv:'#1e3a8a',ht:'#172554',bl:'#eff6ff',bd:'#0b1220',hl:'rgba(239,246,255,0.92)',hd:'rgba(11,18,32,0.92)',sl:'#eff6ff',sd:'#0b1220'}};var ct=localStorage.getItem('shift-calendar-color-theme');if(ct!=='default'&&ct!=='fire'&&ct!=='police')ct='default';var v=CT[ct];var r=document.documentElement;r.dataset.colorTheme=ct;r.style.setProperty('--accent',v.a);r.style.setProperty('--accent-strong',v.as);r.style.setProperty('--accent-soft',v.aso);r.style.setProperty('--hero-from',v.hf);r.style.setProperty('--hero-via',v.hv);r.style.setProperty('--hero-to',v.ht);var t=localStorage.getItem('shift-calendar-theme');var dark=t==='dark';if(t==='schedule'){var light=true;try{var s=JSON.parse(localStorage.getItem('shift-calendar-theme-schedule')||'{}');var a=String(s.lightStart||'07:00').split(':');var b=String(s.lightEnd||'19:00').split(':');var sm=(+a[0]||0)*60+(+a[1]||0);var em=(+b[0]||0)*60+(+b[1]||0);var n=new Date();var nm=n.getHours()*60+n.getMinutes();if(sm===em)light=true;else if(sm<em)light=nm>=sm&&nm<em;else light=nm>=sm||nm<em;}catch(e){}dark=!light;}if(dark){r.classList.add('dark');r.style.colorScheme='dark';}else{r.style.colorScheme='light';}r.style.setProperty('--background',dark?v.bd:v.bl);r.style.setProperty('--header-surface',dark?v.hd:v.hl);var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',dark?v.sd:v.sl);}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var cap=window.Capacitor;if(!cap||typeof cap.isNativePlatform!=="function"||!cap.isNativePlatform())return;if(navigator.serviceWorker){navigator.serviceWorker.getRegistrations().then(function(regs){regs.forEach(function(r){r.unregister()})})}if(window.caches){caches.keys().then(function(keys){keys.forEach(function(k){caches.delete(k)})})}}catch(e){}})();`,
          }}
        />
        <link rel="preload" href="/images/app-icon-hd.png?v=3" as="image" type="image/png" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content={APP_SHORT_NAME} />
      </head>
      <body className="min-h-full bg-background font-sans text-foreground">
        <ThemeProvider>
          <NativeAppBridge />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
