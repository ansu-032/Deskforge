#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-all}"
case "${TARGET}" in
  writer|sheets|all) ;;
  *)
    echo "Usage: bash packaging/linux/install_local.sh [writer|sheets|all]" >&2
    exit 1
    ;;
esac

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
VENV_BIN="${REPO_ROOT}/.venv/bin"

if [[ ! -x "${VENV_BIN}/python3" ]]; then
  echo "Error: Expected Python virtual environment at ${VENV_BIN}/python3." >&2
  exit 1
fi

APPS_DIR="${HOME}/.local/share/applications"
ICONS_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"

mkdir -p "${APPS_DIR}" "${ICONS_DIR}"

# Deskforge Home ('deskforge.desktop') is kept separate and is not installed here.
rm -f "${APPS_DIR}/deskforge.desktop" "${ICONS_DIR}/deskforge.svg"

install_writer() {
  if ! "${VENV_BIN}/python3" -c "import deskforge_writer" >/dev/null 2>&1; then
    echo "Error: deskforge_writer is not installed in ${REPO_ROOT}/.venv." >&2
    exit 1
  fi
  cp "${SCRIPT_DIR}/icons/deskforge-writer.svg" "${ICONS_DIR}/deskforge-writer.svg"
  cat > "${APPS_DIR}/deskforge-writer.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Deskforge Writer
Comment=Create and edit documents offline (.docx, .txt, .md, and PDF)
Exec=${VENV_BIN}/python3 -m deskforge_writer.main %f
Icon=deskforge-writer
Terminal=false
Categories=Office;WordProcessor;
MimeType=application/vnd.openxmlformats-officedocument.wordprocessingml.document;text/plain;text/markdown;
StartupNotify=true
StartupWMClass=deskforge-writer
EOF
  chmod 644 "${APPS_DIR}/deskforge-writer.desktop"
  echo "Installed Deskforge Writer to ${APPS_DIR}/deskforge-writer.desktop"
}

install_sheets() {
  if ! "${VENV_BIN}/python3" -c "import deskforge_sheets" >/dev/null 2>&1; then
    echo "Error: deskforge_sheets is not installed in ${REPO_ROOT}/.venv." >&2
    exit 1
  fi
  cp "${SCRIPT_DIR}/icons/deskforge-sheets.svg" "${ICONS_DIR}/deskforge-sheets.svg"
  cat > "${APPS_DIR}/deskforge-sheets.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Deskforge Sheets
Comment=Edit spreadsheets and formulas offline (.xlsx, .csv, and PDF)
Exec=${VENV_BIN}/python3 -m deskforge_sheets.main %f
Icon=deskforge-sheets
Terminal=false
Categories=Office;Spreadsheet;
MimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;text/csv;
StartupNotify=true
StartupWMClass=deskforge-sheets
EOF
  chmod 644 "${APPS_DIR}/deskforge-sheets.desktop"
  echo "Installed Deskforge Sheets to ${APPS_DIR}/deskforge-sheets.desktop"
}

if [[ "${TARGET}" == "writer" || "${TARGET}" == "all" ]]; then
  install_writer
fi
if [[ "${TARGET}" == "sheets" || "${TARGET}" == "all" ]]; then
  install_sheets
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APPS_DIR}" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" >/dev/null 2>&1 || true
fi

cat <<'NOTICE'

======================================================================
  Deskforge — 100% Local & Private Offline Apps
======================================================================
  * Fully offline desktop software: all your documents, spreadsheets,
    drafts, and settings stay strictly on your local computer only.
  * No user account, cloud storage, or document telemetry is ever used.
  * New files default to: ~/Deskforge
  * Existing files default to saving back in their original folder.
  * Update notifications (when enabled) only read public release
    version metadata — your files never leave this machine.
======================================================================
NOTICE
