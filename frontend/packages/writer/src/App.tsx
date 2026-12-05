import { useEffect, useState } from "react";
import {
  applyTheme,
  type PywebviewApi,
  waitForDesktopApi,
  type WriterContext,
} from "@deskforge/core-ui";

export function App() {
  const [api, setApi] = useState<PywebviewApi | null>(null);
  const [context, setContext] = useState<WriterContext>({
    app_id: "writer",
    file_path: null,
    file_name: "Untitled.docx",
  });

  useEffect(() => {
    let active = true;
    waitForDesktopApi().then(async (desktopApi) => {
      if (!active || !desktopApi) return;
      setApi(desktopApi);
      const [config, initial] = await Promise.all([
        desktopApi.get_config(),
        desktopApi.get_initial_context ? desktopApi.get_initial_context() : Promise.resolve(null),
      ]);
      if (!active) return;
      applyTheme(config.theme);
      if (initial) {
        setContext(initial);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleNewWindow() {
    if (!api) return;
    await api.open_app("writer");
  }

  async function handleOpenDocx() {
    if (!api) return;
    const chosen = await api.open_file_dialog(["Word Documents (*.docx)"]);
    if (chosen) {
      await api.open_app("writer", chosen);
    }
  }

  return (
    <div className="df-writer">
      <header className="df-writer-topbar">
        <div className="df-writer-doc-info">
          <span className="df-writer-app-name">Deskforge Writer</span>
          <span className="df-writer-filename">{context.file_name}</span>
        </div>

        <div className="df-writer-actions">
          <button type="button" className="df-tool-btn" disabled={!api} onClick={handleNewWindow}>
            New Window
          </button>
          <button type="button" className="df-tool-btn" disabled={!api} onClick={handleOpenDocx}>
            Open .docx...
          </button>
        </div>
      </header>

      <main className="df-writer-workspace">
        <div className="df-writer-page">
          <p className="df-writer-placeholder-note">
            Deskforge Writer shell ready
            {context.file_path ? ` — Target file: ${context.file_path}` : "."}
          </p>
        </div>
      </main>

      <footer className="df-writer-statusbar">
        <span>Offline Local Mode</span>
        <span>{context.file_path ?? "Unsaved document"}</span>
      </footer>
    </div>
  );
}
