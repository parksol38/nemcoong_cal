@echo off
chcp 65001 >nul
set "JAVA_HOME=C:\Program Files\Microsoft\jdk-21.0.12.8-hotspot"
set "PROJECT=D:\shift-calendar\android"
if not exist "%PROJECT%\gradlew.bat" (
  echo 프로젝트 링크가 없습니다. 관리자 CMD에서 아래를 실행하세요:
  echo mklink /J "D:\shift-calendar" "D:\AI 활용\08. 교대근무표"
  pause
  exit /b 1
)
cd /d "%PROJECT%"
echo Gradle sync/build 시작...
call gradlew.bat --no-daemon assembleDebug
if errorlevel 1 (
  echo.
  echo 빌드 실패. Android Studio에서 D:\shift-calendar\android 를 열어주세요.
  pause
  exit /b 1
)
echo.
echo 성공! APK: android\app\build\outputs\apk\debug\
start "" "C:\Program Files\Android\Android Studio\bin\studio64.exe" "%PROJECT%"
pause
