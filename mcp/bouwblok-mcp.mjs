#!/usr/bin/env node
// Koppelprogramma tussen de Claude-app en Bouwblok (MCP-server).
//
// De Claude-app start dit programma. Het luistert alleen op deze computer
// (127.0.0.1, poort 47321) tot Bouwblok verbinding maakt (knop "Claude" in de
// statusbalk van Bouwblok). Elke opdracht van Claude wordt doorgestuurd naar
// Bouwblok; het antwoord gaat terug naar Claude. Er gaat niets over internet.
//
// Instellen in de Claude-app (claude_desktop_config.json):
//   { "mcpServers": { "bouwblok": { "command": "node", "args": ["<pad>/mcp/bouwblok-mcp.mjs"] } } }
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { WebSocketServer } from 'ws';
import { z } from 'zod';

const PORT = Number(process.env.BOUWBLOK_PORT) || 47321;
const TIMEOUT = 30000;
const log = (...a) => console.error('[bouwblok-mcp]', ...a); // stdout is voor MCP zelf

// ------------------------------------------------------------------ verbinding met Bouwblok

let app = null; // de verbonden Bouwblok
let listenError = null;
let nextId = 1;
const pending = new Map();

const allowedOrigin = (o) =>
  !o || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o) || /^(tauri:\/\/localhost|https?:\/\/tauri\.localhost|bouwblok:\/\/app)$/.test(o);

const wss = new WebSocketServer({
  host: '127.0.0.1',
  port: PORT,
  verifyClient: ({ origin }) => allowedOrigin(origin),
});
wss.on('listening', () => log(`wacht op Bouwblok op ws://127.0.0.1:${PORT}`));
wss.on('error', (e) => {
  listenError = e.code === 'EADDRINUSE'
    ? `Poort ${PORT} is al in gebruik, waarschijnlijk door de koppeling in een andere Claude-app (bijv. Claude Desktop én Claude Code tegelijk). Sluit die andere, of gebruik daar Bouwblok.`
    : `De koppeling kon niet starten: ${e.message}`;
  log(listenError);
});
wss.on('connection', (sock) => {
  if (app && app !== sock) app.close();
  app = sock;
  log('Bouwblok verbonden');
  sock.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    p.resolve(msg);
  });
  sock.on('close', () => {
    if (app === sock) app = null;
    for (const [id, p] of pending) {
      clearTimeout(p.timer);
      p.resolve({ ok: false, error: 'De verbinding met Bouwblok is verbroken.' });
      pending.delete(id);
    }
    log('Bouwblok niet meer verbonden');
  });
});

function send(cmd, args) {
  if (listenError) return Promise.resolve({ ok: false, error: listenError });
  if (!app || app.readyState !== 1)
    return Promise.resolve({
      ok: false,
      error:
        'Bouwblok is niet verbonden. Vraag de gebruiker om Bouwblok te openen en rechtsonder op de knop "Claude" te klikken en dan op "Koppeling aanzetten".',
    });
  const id = nextId++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      resolve({ ok: false, error: 'Bouwblok gaf geen antwoord (staat er misschien een venster open?).' });
    }, TIMEOUT);
    pending.set(id, { resolve, timer });
    app.send(JSON.stringify({ id, cmd, args }));
  });
}

/** Opdracht doorsturen en het antwoord in MCP-vorm teruggeven. */
async function forward(cmd, args = {}) {
  const res = await send(cmd, args);
  if (!res.ok) return { isError: true, content: [{ type: 'text', text: res.error ?? 'Onbekende fout.' }] };
  const content = [{ type: 'text', text: res.text ?? 'Klaar.' }];
  if (res.image) content.push({ type: 'image', data: res.image, mimeType: 'image/png' });
  return { content };
}

// ------------------------------------------------------------------ gereedschappen voor Claude

const server = new McpServer(
  { name: 'bouwblok', version: '0.1.0' },
  {
    instructions: [
      'Bouwblok is een eenvoudig 3D-ontwerpprogramma voor huizen (voor scholieren en beginners). Met deze gereedschappen werk je live in het geopende ontwerp van de gebruiker.',
      'Assen: x = naar rechts (oost), z = naar voren (zuid), y = omhoog. Alle maten in meter, hoeken in graden.',
      'Begin met ontwerp_bekijken. Controleer je werk met schermafbeelding.',
      'Een plattegrond (ook van een foto of schets van de gebruiker) zet je het best in één keer met plattegrond_tekenen: geef de hartlijnen van de muren, laat hoeken precies op elkaar aansluiten (zelfde coördinaten), zet deuren en ramen erbij en geef de ruimtes een naam. Lees maten van de foto af; ontbreken die, schat dan met gangbare maten (binnendeur 0,9 m, buitenmuur 0,3 m, binnenmuur 0,1 m).',
      'Daarna eventueel dak_plaatsen, meubel_plaatsen en verven. Alles kan de gebruiker ongedaan maken.',
    ].join('\n'),
  },
);

const level = z.union([z.string(), z.number()]).optional().describe('Verdieping: id (bijv. "L0"), naam of nummer (0 = begane grond). Standaard de actieve verdieping.');
const xz = z.tuple([z.number(), z.number()]);

const tools = [
  ['ontwerp_bekijken', 'Bekijk het hele ontwerp: verdiepingen, ruimtes en alle objecten met id, plaats, maten, deuren en ramen. Gebruik dit eerst.', { verdieping: level }],
  [
    'schermafbeelding',
    'Maak een plaatje van het 3D-beeld zoals de gebruiker het ziet, om je werk te controleren.',
    { aanzicht: z.enum(['huidig', 'iso', 'boven', 'voor', 'zij', 'alles']).optional().describe('Standaard het huidige beeld; iso = schuin van boven.') },
  ],
  ['bibliotheek', 'Lijst van meubels (ids en maten), materialen en kleuren die je kunt gebruiken.', {}],
  [
    'plattegrond_tekenen',
    'Teken een hele plattegrond van één verdieping in één keer (muren, deuren, ramen, ruimtenamen) en zet hem om naar 3D. Ideaal om een foto of schets van een plattegrond over te nemen. Vervangt standaard de plattegrond en de daaruit gemaakte muren van die verdieping.',
    {
      verdieping: level,
      muren: z
        .array(z.object({ van: xz.describe('[x, z] begin van de hartlijn'), naar: xz.describe('[x, z] eind van de hartlijn'), dikte: z.number().optional().describe('meter, standaard 0,2') }))
        .describe('Muren als hartlijnen. Hoeken: gebruik precies dezelfde coördinaten.'),
      deuren: z
        .array(z.object({ muur: z.number().int().describe('index in muren (0 = eerste)'), positie: z.number().optional().describe('afstand van "van" tot het midden van de deur'), breedte: z.number().optional(), hoogte: z.number().optional() }))
        .optional(),
      ramen: z
        .array(
          z.object({
            muur: z.number().int(),
            positie: z.number().optional(),
            breedte: z.number().optional(),
            hoogte: z.number().optional(),
            borstwering: z.number().optional().describe('hoogte van de onderkant boven de vloer, standaard 0,9'),
          }),
        )
        .optional(),
      ruimtes: z.array(z.object({ naam: z.string(), x: z.number(), z: z.number() })).optional().describe('Naam van een ruimte op een punt ergens binnen die ruimte.'),
      vervangen: z.boolean().optional().describe('false = toevoegen aan de bestaande plattegrond'),
      naar_3d: z.boolean().optional().describe('false = alleen de 2D-plattegrond'),
    },
  ],
  ['verdieping_toevoegen', 'Voeg een verdieping toe bovenop de bovenste en maak die actief.', { hoogte: z.number().optional().describe('verdiepingshoogte, standaard 2,8') }],
  ['verdieping_kiezen', 'Maak een verdieping actief (daar komt nieuw werk op).', { verdieping: level }],
  [
    'kamer_maken',
    'Een rechthoekige kamer: vloer en vier muren eromheen. x, z = hoek met de kleinste x en z van de binnenkant.',
    { x: z.number(), z: z.number(), breedte: z.number().describe('binnenmaat in x'), diepte: z.number().describe('binnenmaat in z'), verdieping: level },
  ],
  [
    'muur_maken',
    'Eén losse muur (hartlijn van/naar).',
    { van: xz, naar: xz, dikte: z.number().optional(), hoogte: z.number().optional(), kleur: z.string().optional(), verdieping: level },
  ],
  [
    'deur_of_raam_plaatsen',
    'Een deur of raam in een bestaande muur.',
    {
      muur: z.string().describe('id of naam van de muur'),
      type: z.enum(['deur', 'raam']),
      positie: z.number().optional().describe('afstand van het begin (van) van de muur tot het midden; standaard het midden van de muur'),
      breedte: z.number().optional(),
      hoogte: z.number().optional(),
      borstwering: z.number().optional(),
    },
  ],
  [
    'meubel_plaatsen',
    'Een meubel uit de bibliotheek neerzetten. x, z = midden.',
    {
      meubel: z.string().describe('id uit bibliotheek, bijv. bank, eettafel, bed2'),
      x: z.number(),
      z: z.number(),
      rug: z.enum(['noord', 'oost', 'zuid', 'west']).optional().describe('kant waar de rug/achterkant staat, bijv. tegen de muur'),
      draaiing: z.number().optional().describe('graden; alleen als rug niet gegeven is'),
      breedte: z.number().optional(),
      diepte: z.number().optional(),
      hoogte: z.number().optional(),
      verdieping: level,
    },
  ],
  [
    'vorm_maken',
    'Een blok of cilinder (bijv. schuur, kolom, plantenbak). x, z = midden.',
    {
      vorm: z.enum(['blok', 'cilinder']),
      x: z.number(),
      z: z.number(),
      breedte: z.number(),
      diepte: z.number().optional(),
      hoogte: z.number(),
      y: z.number().optional().describe('hoogte van de onderkant boven de vloer'),
      draaiing: z.number().optional(),
      kleur: z.string().optional(),
      materiaal: z.string().optional(),
      naam: z.string().optional(),
      verdieping: level,
    },
  ],
  [
    'dak_plaatsen',
    'Daken op alle muren van een verdieping (L-, T- en U-vormige huizen krijgen een dak per vleugel).',
    { verdieping: level, type: z.enum(['zadeldak', 'plat', 'lessenaar']).optional(), helling: z.number().optional().describe('graden, standaard 35'), overstek: z.number().optional() },
  ],
  [
    'trap_plaatsen',
    'Een trap naar de verdieping erboven (die krijgt vanzelf een trapgat). x, z = voet van de trap.',
    { x: z.number(), z: z.number(), richting: z.number().describe('looprichting omhoog in graden: 0 = naar +x (oost), 90 = naar +z (zuid)'), breedte: z.number().optional(), verdieping: level },
  ],
  [
    'object_aanpassen',
    'Plaats, maat, naam, kleur of materiaal van een object veranderen. x, z = nieuw midden.',
    {
      id: z.string(),
      x: z.number().optional(),
      z: z.number().optional(),
      breedte: z.number().optional(),
      diepte: z.number().optional(),
      hoogte: z.number().optional(),
      onderkant_y: z.number().optional(),
      draaiing: z.number().optional(),
      naam: z.string().optional(),
      kleur: z.string().optional(),
      materiaal: z.string().optional(),
    },
  ],
  [
    'verven',
    'Een object verven, of alleen één vlak ervan (bij een muur: front en back zijn de twee kanten).',
    { id: z.string(), kleur: z.string().optional(), materiaal: z.string().optional(), vlak: z.enum(['top', 'bottom', 'left', 'right', 'front', 'back', 'side']).optional() },
  ],
  ['verwijderen', 'Objecten verwijderen.', { ids: z.array(z.string()) }],
  ['selecteren', 'Objecten selecteren (zodat de gebruiker ze ziet en kan aanpassen). Lege lijst = niets.', { ids: z.array(z.string()) }],
  ['beschrijving_maken', 'Iets maken uit een korte beschrijving, zoals in Bouwblok zelf: "tafel 2 x 1", "4 stoelen", "kamer 4 bij 3".', { tekst: z.string() }],
  ['ongedaan_maken', 'De laatste stap(pen) ongedaan maken.', { stappen: z.number().int().optional() }],
];

for (const [name, description, shape] of tools) {
  server.registerTool(name, { description, inputSchema: shape }, (args) => forward(name, args));
}

await server.connect(new StdioServerTransport());
log('klaar');
