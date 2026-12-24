import { CONFIG_ERROR_MARKER, isConfigError } from "./config-error";
import { pageTitle } from "./page-meta";

export function renderErrorPage(error?: unknown): string {
  const config = isConfigError(error);
  const title = config ? "App não configurado" : "Esta página não carregou";
  const detail = config
    ? escapeHtml((error as Error).message.slice(CONFIG_ERROR_MARKER.length).trim())
    : "Algo deu errado do nosso lado. Tente de novo ou volte para o início.";

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>${pageTitle(title)}</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 300 16px/1.55 "Nunito Sans", Roboto, "Segoe UI", system-ui, sans-serif; background: radial-gradient(58% 52% at 78% 12%, rgba(0, 203, 254, 0.1) 0%, transparent 68%), linear-gradient(180deg, #10254a 0%, #0a1730 55%) #0a1730; color: #fff; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; box-sizing: border-box; }
      .card { max-width: 28rem; width: 100%; text-align: center; padding: 2rem; box-sizing: border-box; }
      h1 { font-size: 1.25rem; font-weight: 700; margin: 0 0 0.5rem; }
      p { color: #d1d1d1; margin: 0 0 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.5rem 1.25rem; border-radius: 999px; font: inherit; font-weight: 700; cursor: pointer; text-decoration: none; border: 1px solid #00cbfe; }
      a:focus-visible, button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
      .primary { background: #00cbfe; color: #0a1730; }
      .secondary { background: transparent; color: #fff; }
    </style>
  </head>
  <body>
    <main class="card">
      <h1>${title}</h1>
      <p>${detail}</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Tentar de novo</button>
        <a class="secondary" href="/">Ir para o início</a>
      </div>
    </main>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
