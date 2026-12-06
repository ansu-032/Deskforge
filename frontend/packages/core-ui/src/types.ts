export type ThemeMode = "system" | "light" | "dark";

export interface AppConfig {
  theme: ThemeMode;
  recent_limit: number;
  autosave_interval_seconds: number;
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
