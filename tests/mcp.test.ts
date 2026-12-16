// Test van het koppelprogramma: start het zoals de Claude-app dat doet, en
// speel zelf Bouwblok na via de lokale verbinding.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { WebSocket } from 'ws';
import { resolve } from 'node:path';

const PORT = 47399; // aparte poort, zodat een echte koppeling niet in de weg zit
let client: Client;

beforeAll(async () => {
  client = new Client({ name: 'test', version: '1' });
  await client.connect(
    new StdioClientTransport({ command: process.execPath, args: [resolve('mcp/bouwblok-mcp.mjs')], env: { ...process.env, BOUWBLOK_PORT: String(PORT) } as Record<string, string> }),
  );
}, 20000);

afterAll(async () => {
  await client?.close();
});

const text = (r: unknown) => ((r as { content: { type: string; text?: string }[] }).content.find((c) => c.type === 'text')?.text ?? '');

describe('koppeling met de Claude-app', () => {
  it('biedt de gereedschappen aan met uitleg', async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const n of ['ontwerp_bekijken', 'plattegrond_tekenen', 'meubel_plaatsen', 'schermafbeelding', 'dak_plaatsen']) expect(names).toContain(n);
    const plan = tools.find((t) => t.name === 'plattegrond_tekenen')!;
    expect(JSON.stringify(plan.inputSchema)).toContain('muren');
  });

  it('zegt netjes dat Bouwblok niet verbonden is', async () => {
    const r = await client.callTool({ name: 'ontwerp_bekijken', arguments: {} });
    expect(r.isError).toBe(true);
    expect(text(r)).toMatch(/niet verbonden/);
  });

  it('stuurt opdrachten door naar Bouwblok en het antwoord terug', async () => {
    const app = new WebSocket(`ws://127.0.0.1:${PORT}`, { origin: 'http://localhost:5173' });
    const seen: { cmd: string; args: Record<string, unknown> }[] = [];
    app.on('message', (raw) => {
      const msg = JSON.parse(String(raw));
      seen.push(msg);
      if (msg.cmd === 'schermafbeelding') app.send(JSON.stringify({ id: msg.id, ok: true, text: 'plaatje', image: 'iVBORw0KGgo=' }));
      else if (msg.cmd === 'verwijderen') app.send(JSON.stringify({ id: msg.id, ok: false, error: "Object 'x' bestaat niet." }));
      else app.send(JSON.stringify({ id: msg.id, ok: true, text: `gedaan: ${msg.cmd}` }));
    });
    await new Promise((r) => app.on('open', r));
    await new Promise((r) => setTimeout(r, 50));

    const r1 = await client.callTool({ name: 'meubel_plaatsen', arguments: { meubel: 'bank', x: 1, z: 2, rug: 'noord' } });
    expect(text(r1)).toBe('gedaan: meubel_plaatsen');
    expect(seen[0]).toMatchObject({ cmd: 'meubel_plaatsen', args: { meubel: 'bank', x: 1, z: 2, rug: 'noord' } });

    const r2 = await client.callTool({ name: 'schermafbeelding', arguments: { aanzicht: 'iso' } });
    const img = (r2.content as { type: string; data?: string }[]).find((c) => c.type === 'image');
    expect(img?.data).toBe('iVBORw0KGgo=');

    const r3 = await client.callTool({ name: 'verwijderen', arguments: { ids: ['x'] } });
    expect(r3.isError).toBe(true);
    expect(text(r3)).toMatch(/bestaat niet/);
    app.close();
  });

  it('weigert verbindingen van andere websites', async () => {
    const bad = new WebSocket(`ws://127.0.0.1:${PORT}`, { origin: 'https://example.com' });
    const result = await new Promise<string>((r) => {
      bad.on('open', () => r('open'));
      bad.on('error', () => r('geweigerd'));
    });
    expect(result).toBe('geweigerd');
  });
});
