@echo off
setlocal EnableExtensions

title Bayan Studio — Local Multilingual Speech & Translation Studio
set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"
set "VENV_PY=%BACKEND%\.venv\Scripts\python.exe"
set "VENV_UVICORN=%BACKEND%\.venv\Scripts\uvicorn.exe"
set "PORT=8000"
set "URL=http://127.0.0.1:%PORT%"

echo ====================================================================
echo   BAYAN STUDIO — 100%% Local Offline Speech & Translation Studio
echo ====================================================================
echo.

REM 1. Check local Python virtual environment
if not exist "%VENV_PY%" (
    echo [ERROR] Python virtual environment not found at:
    echo         %VENV_PY%
    echo.
    echo Run one-time setup from PowerShell:
    echo   cd "%BACKEND%"
    echo   uv sync --python 3.12
    echo   ^(or: python -m venv .venv ^&^& .\.venv\Scripts\pip install -r requirements.txt^)
    echo.
    pause
    exit /b 1
)

REM 2. Check core local AI & web dependencies
"%VENV_PY%" -c "import fastapi, uvicorn, faster_whisper, ctranslate2, tokenizers, httpx" >nul 2>&1
if errorlevel 1 (
    echo [ERROR] One or more required Python packages are missing in backend\.venv.
    echo         Run inside "%BACKEND%":
    echo           uv sync --python 3.12
    echo.
    pause
    exit /b 1
)

REM 3. Check FFmpeg / FFprobe availability
where ffmpeg >nul 2>&1
if errorlevel 1 (
    echo [ERROR] FFmpeg was not found on PATH.
    echo         Install FFmpeg (e.g. winget install Gyan.FFmpeg) and reopen this launcher.
    echo.
    pause
    exit /b 1
)
where ffprobe >nul 2>&1
if errorlevel 1 (
    echo [ERROR] FFprobe was not found on PATH.
    echo         Install FFmpeg/FFprobe and reopen this launcher.
    echo.
    pause
    exit /b 1
)

REM 4. Verify production frontend bundle exists (auto-build if missing)
if not exist "%FRONTEND%\dist\index.html" (
    echo [INFO] Frontend production build not found. Building frontend\dist...
    where npm.cmd >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] frontend\dist\index.html is missing and npm is not on PATH.
        echo         Install Node.js 20+ and run "npm install && npm run build" in "%FRONTEND%".
        echo.
        pause
        exit /b 1
    )
    pushd "%FRONTEND%"
    if not exist "node_modules" call npm.cmd install --no-audit --no-fund
    call npm.cmd run build
    if errorlevel 1 (
        popd
        echo [ERROR] Frontend build failed. Review errors above.
        pause
        exit /b 1
    )
    popd
)

REM 5. Check if Bayan Studio is already running on port 8000
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%/api/health'; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 (
    echo [OK] Bayan Studio is already running at %URL%
    start "" "%URL%"
    exit /b 0
)

echo [OK] Python environment, local AI engines (CTranslate2/Whisper/NLLB), and FFmpeg verified.
echo [OK] Starting Bayan Studio server at %URL% ...
echo [INFO] Your browser will open automatically once the server is ready.
echo [INFO] Keep this window open while using Bayan Studio. Press Ctrl+C to stop.
echo.

REM Launch background browser-opener once /api/health responds 200 OK
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 45; $i++) { Start-Sleep -Milliseconds 400; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 '%URL%/api/health'; if ($r.StatusCode -eq 200) { Start-Process '%URL%'; exit 0 } } catch {} }"

cd /d "%BACKEND%"
"%VENV_UVICORN%" app.main:app --host 127.0.0.1 --port %PORT%
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo [ERROR] Bayan Studio exited unexpectedly with code %EXIT_CODE%.
    pause
)
exit /b %EXIT_CODE%
