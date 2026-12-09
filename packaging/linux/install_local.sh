#!/usr/bin/env bash
set -euo pipefail

TARGET="${1:-all}"
case "${TARGET}" in
  home|writer|sheets|slides|all) ;;
  *)
    echo "Usage: bash packaging/linux/install_local.sh [home|writer|sheets|slides|all]" >&2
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

install_home() {
  if ! "${VENV_BIN}/python3" -c "import deskforge_home" >/dev/null 2>&1; then
    echo "Error: deskforge_home is not installed in ${REPO_ROOT}/.venv." >&2
    exit 1
  fi
  cp "${SCRIPT_DIR}/icons/deskforge.svg" "${ICONS_DIR}/deskforge.svg"
  cat > "${APPS_DIR}/deskforge.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Deskforge
Comment=Open local documents, spreadsheets, and presentations offline
Exec=${VENV_BIN}/python3 -m deskforge_home.main %u
Icon=deskforge
Terminal=false
Categories=Office;
Keywords=deskforge;office;word;excel;powerpoint;docs;sheets;slides;docx;xlsx;pptx;
StartupNotify=true
StartupWMClass=deskforge-home
EOF
  chmod 644 "${APPS_DIR}/deskforge.desktop"
  echo "Installed Deskforge Home to ${APPS_DIR}/deskforge.desktop"
}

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

install_slides() {
  if ! "${VENV_BIN}/python3" -c "import deskforge_slides" >/dev/null 2>&1; then
    echo "Error: deskforge_slides is not installed in ${REPO_ROOT}/.venv." >&2
    exit 1
  fi
  cp "${SCRIPT_DIR}/icons/deskforge-slides.svg" "${ICONS_DIR}/deskforge-slides.svg"
  cat > "${APPS_DIR}/deskforge-slides.desktop" <<EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=Deskforge Slides
Comment=Create and edit presentations offline (.pptx and PDF)
Exec=${VENV_BIN}/python3 -m deskforge_slides.main %f
Icon=deskforge-slides
Terminal=false
Categories=Office;Presentation;
MimeType=application/vnd.openxmlformats-officedocument.presentationml.presentation;
StartupNotify=true
StartupWMClass=deskforge-slides
EOF
  chmod 644 "${APPS_DIR}/deskforge-slides.desktop"
  echo "Installed Deskforge Slides to ${APPS_DIR}/deskforge-slides.desktop"
}

if [[ "${TARGET}" == "home" || "${TARGET}" == "all" ]]; then
  install_home
fi
if [[ "${TARGET}" == "writer" || "${TARGET}" == "all" ]]; then
  install_writer
fi
if [[ "${TARGET}" == "sheets" || "${TARGET}" == "all" ]]; then
  install_sheets
fi
if [[ "${TARGET}" == "slides" || "${TARGET}" == "all" ]]; then
  install_slides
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
    presentations, drafts, and settings stay strictly on your computer.
  * No user account, cloud storage, or document telemetry is ever used.
  * You can inspect or edit your local config any time in:
      ~/.config/deskforge/config.json
======================================================================
NOTICE
