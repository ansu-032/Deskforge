import type {
  AppConfig,
  AppStatus,
  OpenDocumentResult,
  RecentFile,
  StarterTemplate,
  ThemeMode,
  UpdateCheckResult,
  WriterContext,
} from "./types";

export interface PywebviewApi {
  get_app_info(): Promise<{ app_id: string; platform: string; offline_only: boolean }>;
  get_config(): Promise<AppConfig>;
  set_theme(theme: ThemeMode): Promise<AppConfig>;
  acknowledge_privacy_notice?: () => Promise<AppConfig>;
  set_check_updates?: (enabled: boolean) => Promise<AppConfig>;
  check_for_updates?: (force?: boolean) => Promise<UpdateCheckResult>;
  open_external_url?: (url: string) => Promise<boolean>;
  list_apps(): Promise<AppStatus[]>;
  list_fonts(): Promise<string[]>;
  list_recent_files(app_id?: string | null): Promise<RecentFile[]>;
  remove_recent_file(file_path: string): Promise<boolean>;
  open_app(
    app_id: string,
    file_path?: string | null,
    template?: string | null,
  ): Promise<{ ok: boolean; app_id: string }>;
  open_file_dialog(file_types?: string[] | null): Promise<string | null>;
  save_file_dialog(default_filename?: string, file_types?: string[] | null): Promise<string | null>;
  set_window_title(title: string): Promise<boolean>;
  open_document_from_home(): Promise<OpenDocumentResult>;
  list_templates?: () => Promise<StarterTemplate[]>;
  get_initial_context?: () => Promise<WriterContext>;
}

declare global {
  interface Window {
    pywebview?: {
      api?: PywebviewApi;
    };
  }
}

export function isDesktopHost(): boolean {
  return Boolean(
    window.pywebview?.api && typeof window.pywebview.api.get_config === "function",
  );
}

export async function waitForDesktopApi(timeoutMs = 8000): Promise<PywebviewApi | null> {
  if (isDesktopHost() && window.pywebview?.api) {
    return window.pywebview.api;
  }

  return new Promise((resolve) => {
    let settled = false;
    const start = Date.now();

    function finish(api: PywebviewApi | null) {
      if (settled) return;
      settled = true;
      window.clearInterval(timer);
      window.removeEventListener("pywebviewready", onReady);
      resolve(api);
    }

    function onReady() {
      if (isDesktopHost() && window.pywebview?.api) {
        finish(window.pywebview.api);
      }
    }

    window.addEventListener("pywebviewready", onReady);

    const timer = window.setInterval(() => {
      if (isDesktopHost() && window.pywebview?.api) {
        finish(window.pywebview.api);
      } else if (Date.now() - start >= timeoutMs) {
        finish(null);
      }
    }, 25);
  });
}

export function applyTheme(theme: ThemeMode): void {
  document.documentElement.setAttribute("data-theme", theme);
}
