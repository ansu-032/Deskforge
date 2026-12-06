export type ThemeMode = "system" | "light" | "dark";

export interface AppConfig {
  theme: ThemeMode;
  recent_limit: number;
  autosave_interval_seconds: number;
  privacy_notice_seen?: boolean;
  check_updates?: boolean;
}

export interface UpdateCheckResult {
  ok: boolean;
  status: "update_available" | "up_to_date" | "offline" | "disabled";
  update_available: boolean;
  current_version: string;
  latest_version?: string;
  release_name?: string;
  release_notes?: string;
  release_url?: string;
  error?: string;
}

export interface AppStatus {
  app_id: "writer" | "sheets" | "slides" | string;
  name: string;
  description: string;
  extensions: string[];
  installed: boolean;
  ready: boolean;
}

export interface RecentFile {
  path: string;
  name: string;
  app_id: string;
  last_opened_at: string;
  exists: boolean;
}

export interface OpenDocumentResult {
  ok: boolean;
  cancelled?: boolean;
  app_id?: string;
  path?: string;
  error?: string;
}

export interface WriterContext {
  app_id: string;
  file_path: string | null;
  file_name: string;
}

export interface StarterTemplate {
  id: string;
  app_id?: string;
  name: string;
  description: string;
}
