@echo off
chcp 65001 >nul
cd /d "%~dp0.."
echo.
echo === 오늘도 출동 Vercel 배포 ===
echo.

where vercel >nul 2>&1
if errorlevel 1 (
  echo Vercel CLI 설치 중...
  call npm exec --yes vercel@latest --version >nul
)

echo 1/2 로그인 확인...
call npm exec --yes vercel@latest whoami 2>nul
if errorlevel 1 (
  echo.
  echo 브라우저에서 Vercel 로그인이 필요합니다.
  call npm exec --yes vercel@latest login
)

echo.
echo 2/2 프로덕션 배포 중...
call npm exec --yes vercel@latest deploy --prod --yes
if errorlevel 1 (
  echo.
  echo 배포 실패. 위 메시지를 확인해 주세요.
  exit /b 1
)

echo.
echo 완료! https://shift-calendar-three.vercel.app
echo manifest 에서 name 이 "오늘도 출동" 인지 확인하세요.
pause
