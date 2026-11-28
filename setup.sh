#!/usr/bin/env bash

set -e
cd "$(dirname "$0")"

echo "Setting up OpenWeed..."

if ! command -v python3.12 >/dev/null 2>&1; then
    echo "Please install Python 3.12 first."
    exit 1
fi

python3.12 -m venv .venv
source .venv/bin/activate

python -m pip install --upgrade pip

if [[ "$(uname -s)" == "Darwin" && "$(uname -m)" == "x86_64" ]]; then
    python -m pip install -r requirements-mac-intel.txt
else
    python -m pip install -r requirements.txt
fi

echo "Installation complete."
echo "Activate: source .venv/bin/activate"
echo "Launch: python app.py"
