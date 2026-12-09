#!/usr/bin/env bash
set -euo pipefail

APPS_DIR="${HOME}/.local/share/applications"
ICONS_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"

rm -f "${APPS_DIR}/deskforge.desktop" "${APPS_DIR}/deskforge-writer.desktop" "${APPS_DIR}/deskforge-sheets.desktop" "${APPS_DIR}/deskforge-slides.desktop"
rm -f "${ICONS_DIR}/deskforge.svg" "${ICONS_DIR}/deskforge-writer.svg" "${ICONS_DIR}/deskforge-sheets.svg" "${ICONS_DIR}/deskforge-slides.svg"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APPS_DIR}" >/dev/null 2>&1 || true
fi

echo "Removed local Deskforge desktop launchers."
