// Handmatige eind-tot-eindtest: speelt de Claude-app na. Start dit, zet in Bouwblok
// de Claude-koppeling aan, en het script geeft een paar opdrachten.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const out = process.argv[2] ?? 'bouwblok-claude.png';
const c = new Client({ name: 'e2e', version: '1' });
// Met BOUWBLOK_EXE: test het koppelprogramma dat in het gebouwde programma zit.
const exe = process.env.BOUWBLOK_EXE;
await c.connect(
  new StdioClientTransport(
    exe
      ? { command: exe, args: [resolve(exe, '..', 'resources', 'mcp', 'bouwblok-mcp.mjs')], env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }
      : { command: process.execPath, args: [resolve('mcp/bouwblok-mcp.mjs')] },
  ),
);
const call = async (name, args = {}) => {
  const r = await c.callTool({ name, arguments: args });
  const txt = r.content.find((x) => x.type === 'text')?.text ?? '';
  console.log(`${r.isError ? '✗' : '✓'} ${name}: ${txt.slice(0, 300)}`);
  return r;
};
for (let i = 0; i < 90; i++) {
  const r = await c.callTool({ name: 'ontwerp_bekijken', arguments: {} });
  if (!r.isError) break;
  await new Promise((r) => setTimeout(r, 1000));
}
if (process.env.TEKEN)
  await call('plattegrond_tekenen', {
    muren: [
      { van: [0, 0], naar: [8, 0], dikte: 0.3 },
      { van: [8, 0], naar: [8, 6], dikte: 0.3 },
      { van: [8, 6], naar: [0, 6], dikte: 0.3 },
      { van: [0, 6], naar: [0, 0], dikte: 0.3 },
      { van: [5, 0], naar: [5, 6], dikte: 0.1 },
    ],
    deuren: [{ muur: 2, positie: 6 }, { muur: 4, positie: 4.5 }],
    ramen: [{ muur: 2, positie: 2.5, breedte: 1.8 }],
    ruimtes: [{ naam: 'Slaapkamer', x: 6.5, z: 3 }, { naam: 'Woonkamer', x: 2.5, z: 3 }],
  });
const look = await call('ontwerp_bekijken');
const data = JSON.parse(look.content[0].text);
console.log('ruimtes:', JSON.stringify(data.ruimtes));
await call('dak_plaatsen', { type: 'zadeldak', helling: 35 });
const room = data.ruimtes.L0?.[0];
if (room) await call('meubel_plaatsen', { meubel: 'bank', x: room.punt[0], z: room.punt[1], rug: 'noord' });
await call('meubel_plaatsen', { meubel: 'raket', x: 0, z: 0 });
const wall = data.objecten.find((o) => o.soort === 'wall');
await call('deur_of_raam_plaatsen', { muur: wall.id, type: 'raam', breedte: 1.2 });
const shot = await call('schermafbeelding', { aanzicht: 'iso' });
const img = shot.content.find((x) => x.type === 'image');
if (img) writeFileSync(out, Buffer.from(img.data, 'base64'));
console.log('plaatje:', img ? out : 'geen');
await c.close();
