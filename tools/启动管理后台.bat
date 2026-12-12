@echo off
chcp 65001 >nul
set PYTHONUTF8=1
cd /d "%~dp0.."
where python >nul 2>&1
if %errorlevel%==0 (
  python tools\admin_console.py
) else (
  where py >nul 2>&1
  if %errorlevel%==0 (
    py -3 tools\admin_console.py
  ) else (
    echo 未检测到 Python 3，请先安装 Python 并将其加入 PATH。
  )
)
pause
