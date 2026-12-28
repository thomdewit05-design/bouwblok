# YouTube Shorts-maker

Maakt verticale YouTube Shorts (1080x1920, 30 beelden per seconde) vanuit code. Er zijn nu acht video's: `engine-oil`, `brakes`, `coolant`, `tires`, `real-physics`, `void`, `easy-obby` en `red-button` (de laatste twee zijn sketches met twee stemmen). Dit staat los van de Bouwblok-app in dezelfde repo.

## Eenmalig klaarzetten

Je hebt [Node.js](https://nodejs.org) (22 of nieuwer) en [FFmpeg](https://ffmpeg.org) nodig. Open een terminal in de map `youtube-shorts` en typ:

```
npm install
npm run setup
```

`setup` haalt de gratis stem (Kokoro) en de spraakherkenning (Whisper) op, samen ongeveer 560 MB. Alles blijft in de map `models/`. Daarna werkt het maken van de stem zonder internet, zonder account en zonder kosten.

## Een video maken

```
npm run voice  -- engine-oil     stem maken en woordtijden bepalen
npm run sound  -- engine-oil     geluidseffecten maken en onder de stem mengen
npm run stills -- engine-oil     één beeld per scène, in out/stills/engine-oil
npm run render -- engine-oil     de hele video, in out/engine-oil.mp4 met de YouTube-tekst in out/engine-oil.txt
npm run check  -- engine-oil     formaat, geluid, verstaanbaarheid en lus controleren
```

Verander je iets in de tekst, begin dan weer bij `voice`: de lengte van de stem bepaalt de lengte van elke scène. Met `npm run studio` bekijk je de video live in je browser.

## Een nieuwe video

1. Maak een map, bijvoorbeeld `videos/brakes/`, met een eigen `script.json`. Kijk de opzet af bij `videos/engine-oil/script.json`:
   - `gesproken`: wat de stem zegt en wat er in de ondertitels komt.
   - `gesprokenAls` (mag weg): een langere zin die wordt ingesproken en daarna na de tekst van `gesproken` wordt afgeknipt. Handig om het slot te laten doorlopen in het begin.
   - `tekstInBeeld`: grote tekst bovenin.
   - `stilteVoor` en `stilteNa`: pauzes in seconden.
   - `geluid`: namen van effecten. De lijst staat in `scripts/sound.mjs`.
   - `stilstaandBeeld`: welk moment `stills` laat zien (0 = begin, 1 = eind van de scène).
2. Draai `npm run voice -- brakes`. Kent de stem een woord niet, dan stopt het script en zegt het welk woord je moet toevoegen aan `scripts/lib/uitspraak.txt`.
3. Bouw **nieuwe** scènes in `videos/brakes/scenes/` en een `videos/brakes/index.tsx`. Je kunt dit aan Claude Code vragen: "Maak de scènes voor videos/brakes op basis van script.json, met de bouwstenen uit src/shared."
4. Voeg de video toe in `src/Root.tsx` (één regel).
5. Draai `sound`, `stills`, `render` en `check`.

Kopieer de scènes van een oude video niet. Alleen `src/shared/` (licht, materialen, camera, olie, rook, vonken, ondertitels) is bedoeld om te hergebruiken. YouTube betaalt geen advertentiegeld voor sjabloonvideo's die op elkaar lijken.

## Regels voor de beelden

- Alles hangt af van het framenummer. Gebruik geen `Math.random()`, `Date.now()` of `useFrame`-klok, want dan flikkert de video. Gebruik `hash()` uit `src/shared/math.ts` voor willekeur.
- Laat iets precies op een woord gebeuren met `wordFrame(t, 'dark')`.

## Snelheid

Met een videokaart gaat renderen veel sneller. Zonder videokaart kost elk beeld ongeveer een seconde of twee.
