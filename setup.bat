@echo off
cd /d "%~dp0"

echo Setting up OpenWeed...

py -3.12 --version >nul 2>&1
if errorlevel 1 (
    echo Please install Python 3.12 first.
    exit /b 1
)

py -3.12 -m venv .venv
if errorlevel 1 exit /b 1

call .venv\Scripts\activate.bat
if errorlevel 1 exit /b 1

python -m pip install --upgrade pip
if errorlevel 1 exit /b 1

python -m pip install -r requirements.txt
if errorlevel 1 exit /b 1

echo Installation complete.
echo Activate: .venv\Scripts\activate.bat
echo Launch: python app.py
