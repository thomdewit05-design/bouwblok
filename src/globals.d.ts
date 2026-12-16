/** Volledig pad naar mcp/bouwblok-mcp.mjs (ingevuld door Vite). */
declare const __MCP_SCRIPT__: string;

/** Alleen in het desktopprogramma (Electron): zie electron/preload.cjs. */
interface BouwblokDesktop {
  platform: string;
  claudeConfig(): Promise<{ entry: { command: string; args: string[]; env: Record<string, string> }; file: string }>;
  installClaude(): Promise<{ ok: true; file: string } | { ok: false; error: string }>;
  onOpenFile(fn: (file: { name: string; text: string }) => void): () => void;
}
interface Window {
  bouwblokDesktop?: BouwblokDesktop;
}
