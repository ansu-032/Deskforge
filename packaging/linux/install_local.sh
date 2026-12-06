#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
VENV_BIN="${REPO_ROOT}/.venv/bin"

if [[ ! -x "${VENV_BIN}/python3" ]] || ! "${VENV_BIN}/python3" -c "import deskforge_writer, deskforge_sheets" >/dev/null 2>&1; then
  echo "Error: Expected Deskforge Writer and Sheets packages inside ${REPO_ROOT}/.venv." >&2
  echo "Make sure .venv has deskforge-core, deskforge-writer, and deskforge-sheets installed." >&2
  exit 1
fi

APPS_DIR="${HOME}/.local/share/applications"
ICONS_DIR="${HOME}/.local/share/icons/hicolor/scalable/apps"

mkdir -p "${APPS_DIR}" "${ICONS_DIR}"

# Deskforge Home ('deskforge.desktop') is kept as a separate module and is not installed here.
rm -f "${APPS_DIR}/deskforge.desktop" "${ICONS_DIR}/deskforge.svg"

cp "${SCRIPT_DIR}/icons/deskforge-writer.svg" "${ICONS_DIR}/deskforge-writer.svg"
cp "${SCRIPT_DIR}/icons/deskforge-sheets.svg" "${ICONS_DIR}/deskforge-sheets.svg"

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
EOF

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
EOF

chmod 644 "${APPS_DIR}/deskforge-writer.desktop" "${APPS_DIR}/deskforge-sheets.desktop"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "${APPS_DIR}" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "${HOME}/.local/share/icons/hicolor" >/dev/null 2>&1 || true
fi

cat <<'NOTICE'

======================================================================
  Deskforge Writer & Deskforge Sheets — 100% Local & Private
======================================================================
  * Fully offline desktop suite: all your documents, spreadsheets,
    drafts, and settings stay strictly on your local computer only.
  * No user account, cloud storage, or document telemetry is ever used.
  * New files default to: ~/Deskforge
  * Existing files default to saving back in their original folder.
  * Update notifications (when enabled) only read public release
    version metadata — your files never leave this machine.
======================================================================

Installed Deskforge Writer and Deskforge Sheets to:
NOTICE
echo "  ${APPS_DIR}"
echo "You can now launch Deskforge Writer and Deskforge Sheets from your Applications menu."
