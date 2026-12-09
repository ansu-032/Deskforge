import { useCallback, useEffect, useState } from "react";
import {
  applyTheme,
  type AppStatus,
  type PywebviewApi,
  type RecentFile,
  type StarterTemplate,
  type ThemeMode,
  waitForDesktopApi,
} from "@deskforge/core-ui";

function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return parsed.toLocaleString();
}

export function App() {
  const [api, setApi] = useState<PywebviewApi | null>(null);
  const [apps, setApps] = useState<AppStatus[]>([]);
  const [templates, setTemplates] = useState<StarterTemplate[]>([]);
  const [templateFilter, setTemplateFilter] = useState<"all" | "writer" | "sheets" | "slides">("all");
  const [recentFiles, setRecentFiles] = useState<RecentFile[]>([]);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadHomeData = useCallback(async (desktopApi: PywebviewApi) => {
    const [config, appList, recent, templateList] = await Promise.all([
      desktopApi.get_config(),
      desktopApi.list_apps(),
      desktopApi.list_recent_files(),
      desktopApi.list_templates ? desktopApi.list_templates() : Promise.resolve([]),
    ]);
    setTheme(config.theme);
    applyTheme(config.theme);
    setApps(appList);
    setRecentFiles(recent);
    setTemplates(templateList);
  }, []);

  useEffect(() => {
    let active = true;
    waitForDesktopApi().then(async (desktopApi) => {
      if (!active) return;
      if (!desktopApi) {
        setError("Deskforge desktop bridge is not available in a standalone browser.");
        setLoading(false);
        return;
      }
      setApi(desktopApi);
      try {
        await loadHomeData(desktopApi);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load Deskforge Home.");
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [loadHomeData]);

  async function handleLaunchApp(appId: string, filePath?: string, templateId?: string) {
    if (!api) return;
    setError(null);
    try {
      await api.open_app(appId, filePath ?? null, templateId ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not open ${appId}.`);
    }
  }

  async function handleOpenFile() {
    if (!api) return;
    setError(null);
    try {
      const result = await api.open_document_from_home();
      if (!result.ok && !result.cancelled && result.error) {
        setError(result.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open document.");
    }
  }

  async function handleRemoveRecent(path: string) {
    if (!api) return;
    await api.remove_recent_file(path);
    const updated = await api.list_recent_files();
    setRecentFiles(updated);
  }

  async function handleThemeChange(nextTheme: ThemeMode) {
    setTheme(nextTheme);
    applyTheme(nextTheme);
    if (!api) return;
    await api.set_theme(nextTheme);
  }

  return (
    <div className="df-home">
      <aside className="df-sidebar">
        <div>
          <div className="df-brand">
            <h1 className="df-brand-title">Deskforge</h1>
            <p className="df-brand-subtitle">Offline Office Suite</p>
          </div>

          <button
            type="button"
            className="df-btn df-btn-primary"
            disabled={!api}
            onClick={handleOpenFile}
          >
            <span>Open Local File...</span>
          </button>

          <p className="df-section-label">Applications</p>
          <div className="df-nav-list">
            {apps.map((app) => (
              <button
                key={app.app_id}
                type="button"
                className="df-btn"
                disabled={!api || !app.installed || !app.ready}
                title={app.description}
                onClick={() => handleLaunchApp(app.app_id)}
              >
                <span>{app.name.replace("Deskforge ", "")}</span>
                <span className="df-badge">
                  {!app.installed ? "Not installed" : app.ready ? app.extensions[0] : "Planned"}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="df-sidebar-footer">
          <label htmlFor="theme-select" className="df-field-label">
            Appearance
          </label>
          <select
            id="theme-select"
            className="df-select"
            value={theme}
            onChange={(event) => handleThemeChange(event.target.value as ThemeMode)}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
            <option value="system">System</option>
          </select>
        </div>
      </aside>

      <main className="df-main">
        {templates.length > 0 && (
          <section className="df-templates-section" aria-label="Start from Template">
            <div className="df-main-header">
              <h2 className="df-main-title">Start from Template</h2>
              <div className="df-template-filters" role="tablist" aria-label="Filter templates by application">
                {(["all", "writer", "sheets", "slides"] as const).map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={templateFilter === key}
                    className={`df-filter-pill ${templateFilter === key ? "is-active" : ""}`}
                    onClick={() => setTemplateFilter(key)}
                  >
                    {key === "all" ? "All" : key === "sheets" ? "Sheets (Excel)" : key.charAt(0).toUpperCase() + key.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="df-template-groups">
              {([
                { id: "writer", label: "Writer" },
                { id: "sheets", label: "Sheets (Excel)" },
                { id: "slides", label: "Slides" },
              ] as const)
                .filter((group) => templateFilter === "all" || templateFilter === group.id)
                .map((group) => {
                  const groupTemplates = templates.filter((tpl) => (tpl.app_id || "writer") === group.id);
                  if (groupTemplates.length === 0) return null;
                  return (
                    <div key={group.id} className={`df-template-group df-group-${group.id}`}>
                      <div className="df-template-group-head">
                        <h3 className="df-template-group-title">{group.label}</h3>
                        <span className="df-badge">{groupTemplates.length} formats</span>
                      </div>
                      <div className="df-templates-grid">
                        {groupTemplates.map((tpl) => (
                          <button
                            key={`${group.id}-${tpl.id}`}
                            type="button"
                            className="df-template-card"
                            disabled={!api}
                            onClick={() => void handleLaunchApp(group.id, undefined, tpl.id)}
                          >
                            <span className="df-template-name">{tpl.name}</span>
                            <span className="df-template-desc">{tpl.description}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        <div className="df-main-header">
          <h2 className="df-main-title">Recent Files</h2>
          <span className="df-badge">Stored locally on this machine</span>
        </div>

        {error && <div className="df-error">{error}</div>}

        {loading ? (
          <div className="df-empty">Loading workspace...</div>
        ) : recentFiles.length === 0 ? (
          <div className="df-empty">
            No recent files yet. Launch Writer or open a local document to begin.
          </div>
        ) : (
          <table className="df-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>App</th>
                <th>Location</th>
                <th>Last Opened</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {recentFiles.map((item) => (
                <tr
                  key={item.path}
                  className={item.exists ? "df-row-clickable" : undefined}
                  onClick={() => {
                    if (item.exists) {
                      void handleLaunchApp(item.app_id, item.path);
                    }
                  }}
                >
                  <td>{item.name}</td>
                  <td>{item.app_id}</td>
                  <td className="df-path-cell" title={item.path}>
                    {item.path}
                  </td>
                  <td>{formatTimestamp(item.last_opened_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="df-link-btn"
                      onClick={(event) => {
                        event.stopPropagation();
                        void handleRemoveRecent(item.path);
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </div>
  );
}
