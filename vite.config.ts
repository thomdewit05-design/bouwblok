import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  define: {
    // Waar het koppelprogramma voor de Claude-app staat (voor de uitleg in de app)
    __MCP_SCRIPT__: JSON.stringify(resolve('mcp/bouwblok-mcp.mjs')),
  },
});
