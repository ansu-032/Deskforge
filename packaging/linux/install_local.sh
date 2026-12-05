#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
VENV_BIN="${REPO_ROOT}/.venv/bin"

if [[ ! -x "${VENV_BIN}/deskforge" || ! -x "${VENV_BIN}/deskforge-writer" ]]; then
  echo "Error: Expected ${VENV_BIN}/deskforge and ${VENV_BIN}/deskforge-writer." >&2
  echo "Make sure your .venv is created and packages are installed in editable mode." >&2
  exit 1
fi

APPS_DIR="${HOME}/.local/share/applications"
ICONS_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"

mkdir -p "${APPS_DIR}" "${ICONS_DIR}"

cp "${SCRIPT_DIR}/icons/deskforge.svg" "${ICONS_DIR}/deskforge.svg"
cp "${SCRIPT_DIR}/icons/deskforge-writer.svg" "${ICONS_DIR}/deskforge-writer.svg"

cat > "${APPS_DIR}/deskforge.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Deskforge
Comment=Offline Desktop Office Suite
Exec=${VENV_BIN}/deskforge
Icon=deskforge
Terminal=false
Categories=Office;
StartupNotify=true
EOF

cat > "${APPS_DIR}/deskforge-writer.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Deskforge Writer
Comment=Create and edit Word documents offline (.docx and PDF)
Exec=${VENV_BIN}/deskforge-writer %f
Icon=deskforge-writer
Terminal=false
Categories=Office;WordProcessor;
MimeType=application/vnd.openxmlformats-officedocument.wordprocessingml.document;
StartupNotify=true
EOF

chmod 644 "${APPS_DIR}/deskforge.desktop" "${APPS_DIR}/deskforge-writer.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APPS_DIR}" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" >/dev/null 2>&1 || true
fi

echo "Installed Deskforge launchers to ${APPS_DIR}."
echo "You can now open Deskforge and Deskforge Writer from the Ubuntu Applications menu."
