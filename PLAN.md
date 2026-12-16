# Plan: "Bouwblok" – simpel 3D-ontwerpprogramma voor iedereen

> Werktitel: **Bouwblok**. Een desktopprogramma (Windows, later Mac) waarmee je net als in SketchUp gebouwen, kamers en objecten in 3D tekent, maar dan logischer en makkelijker. Met een knop voor mooie, realistische renders.

---

## 1. Doel en doelgroep

**Doel:** binnen 10 minuten na installatie een kamer of huisje kunnen tekenen, zonder handleiding.

**Voor wie:**
- Studenten (bouwkunde, interieur, architectuur, techniek)
- Middelbare scholieren
- Iedereen die thuis een verbouwing, tuin of kamer wil uitproberen

**Wat we beter doen dan SketchUp:**

| Probleem in SketchUp | Oplossing in Bouwblok |
|---|---|
| Vlakken "plakken" aan elkaar en alles vervormt | Elk object is los, tenzij je het bewust samenvoegt |
| Groepen/componenten zijn verwarrend | Eén begrip: **Object**. Kopieën blijven gekoppeld als je dat aanvinkt |
| Veel losse gereedschappen met sneltoetsen | Max. 8 hoofdgereedschappen, altijd zichtbaar met tekst erbij |
| Maten typen is onduidelijk | Tijdens het tekenen verschijnt een maatvakje dat je direct invult |
| Inferentie (snappen) is onvoorspelbaar | Duidelijke kleurtjes + tekstlabel ("op lijn", "midden", "haaks") |
| Renderen vergt dure plug-ins | Ingebouwde render-knop |
| Engelstalig/technisch | Nederlandstalig (en Engels), gewone woorden |

---

## 2. Kernprincipes van het ontwerp

1. **Alles heeft een naam die je snapt** – "Muur", "Vloer", "Raam", niet "Push/Pull" of "Component".
2. **Altijd zien wat er gebeurt** – een hulpregel onderin vertelt wat de volgende stap is ("Klik het eindpunt van de muur, of typ de lengte").
3. **Niks kan echt kapotgaan** – onbeperkt ongedaan maken + een tijdlijn met automatisch opgeslagen versies.
4. **Echte maten** – je tekent in meters/centimeters, met de maat altijd zichtbaar.
5. **Beginner- en Expertmodus** – beginners zien alleen de basis; experts kunnen extra gereedschap aanzetten.

---

## 3. Functies

### 3.1 Basis (versie 1.0)

**Gereedschappen (linkerbalk, met icoon + tekst):**
1. **Selecteren** – klikken, slepen voor meerdere
2. **Lijn / Vorm tekenen** – lijn, rechthoek, cirkel, veelhoek op de grond of op een vlak
3. **Optrekken** – een vlak omhoog trekken tot een blok (zoals Push/Pull, maar maakt altijd een los object)
4. **Verplaatsen** – met pijlen in X/Y/Z richting zodat je niet per ongeluk scheef schuift
5. **Draaien** – met een draaicirkel en vaste stappen (15°, 45°, 90°)
6. **Schalen / Maat aanpassen** – maten direct in een vakje typen
7. **Meten** – meetlint en hulplijnen
8. **Verf** – materiaal of kleur op een vlak of object slepen

**Slimme bouwgereedschappen (wat het echt makkelijker maakt):**
- **Muur tekenen** – klik punten op de plattegrond, muren met dikte en hoogte ontstaan vanzelf
- **Kamer tekenen** – rechthoek trekken = vloer + 4 muren in één keer
- **Deur/raam plaatsen** – slepen op een muur, maakt automatisch een gat
- **Verdieping toevoegen** – nieuwe laag bovenop, verdiepingen apart aan/uit te zetten
- **Dak** – kies plat, zadeldak of lessenaardak, past zich aan de muren aan

**Navigatie:**
- Rechtermuis = draaien, middelste muis = schuiven, scrollwiel = zoomen
- Knoppen voor vaste aanzichten: Boven, Voor, Zij, 3D
- "Vind mijn model"-knop als je verdwaald bent
- Optie: rondlopen als persoon (WASD) door je ontwerp

**Overzicht (rechterpaneel):**
- **Lijst met objecten** – naam geven, verbergen, vergrendelen
- **Eigenschappen** – maten, positie, materiaal van wat je geselecteerd hebt
- **Bibliotheek** – meubels, planten, mensen, auto's om te slepen (gratis basisset)

**Bestanden:**
- Eigen formaat (`.bblok`), automatisch opslaan
- Importeren: `.obj`, `.stl`, `.glb/.gltf`, `.dxf` (plattegrond als onderlegger), afbeelding als onderlegger
- Exporteren: `.obj`, `.stl` (3D-printen), `.glb`, PNG/JPG, PDF plattegrond met maten

### 3.2 Render-studio (versie 1.0 – simpel, 1.5 – uitgebreid)

Een aparte modus via een grote knop **"Mooie render maken"**:

1. **Kies een sfeer** (voorinstellingen): Zonnige dag, Bewolkt, Zonsondergang, Avond binnen, Studio (witte achtergrond)
2. **Kies een camerastandpunt** – sla camerastandpunten op als "foto's"
3. **Kwaliteit**: Snel voorbeeld / Goed / Beste (langer wachten)
4. **Klik op Render** → zie het beeld steeds scherper worden, opslaan als PNG/JPG

Techniek: een **path tracer** (rekent echte lichtstralen) die op de videokaart draait. Realistische schaduwen, reflecties, glas en zachte lichtval.

**Materialen met echte uitstraling:** hout, beton, baksteen, glas, metaal, stof, gras, tegels – elk met ruwheid/glans, zodat renders er direct goed uitzien zonder instellingen.

**Later (1.5+):**
- Lampen plaatsen (plafondlamp, spot, ledstrip)
- Zonnestand op datum, tijd en locatie
- Diepte-onscherpte (focus), belichting
- Panorama 360° en korte rondvliegvideo
- Optioneel: AI-"opknapper" die een render extra fotorealistisch maakt

### 3.3 Hulp voor beginners
- **Interactieve lessen** in het programma zelf ("Teken je eerste kamer" in 5 stappen)
- **Hulpregel** onderin met wat je nu moet doen
- **Sjablonen** bij het starten: Lege tuin, Slaapkamer, Huisje, Klaslokaal, Productontwerp
- Fouten in gewone taal ("Deze vorm is niet gesloten, daarom kan hij niet opgetrokken worden")

### 3.4 Voor docenten en studenten (versie 2.0)
- Opdracht-sjablonen die een docent kan delen
- Plattegrond + gevels automatisch als tekening met maatvoering (PDF)
- Oppervlakte en inhoud automatisch berekend per ruimte (m², m³)
- Samenwerken / delen via link (later, cloud)

---

## 4. Techniek

### Aanbevolen opbouw

| Onderdeel | Keuze | Waarom |
|---|---|---|
| Desktop-schil | **Tauri** (Rust) | Kleine installer (~10 MB), snel, werkt op Windows/Mac/Linux |
| Gebruikersinterface | **React + TypeScript** | Veel kennis en hulpmiddelen beschikbaar, snel bouwen |
| 3D-weergave | **Three.js** (WebGL/WebGPU) | Bewezen, groot, goed gedocumenteerd |
| Geometrie (vormen, gaten in muren) | **Manifold** (via WebAssembly) | Betrouwbaar optellen/aftrekken van vormen (booleans) |
| Renderen | **three-gpu-pathtracer** | Fotorealistische path tracing op de GPU binnen Three.js |
| Materialen | PBR-materialen (bv. van ambientCG, CC0-licentie) | Gratis en mooi |
| Bestandsformaat | JSON + glTF in één zip (`.bblok`) | Open, makkelijk te debuggen |
| Ongedaan maken | Command-patroon (elke actie = commando) | Onbeperkt undo/redo |

**Alternatief:** als het tekenen in de browser-techniek te traag blijkt bij grote modellen, kan de 3D-kern later naar **Godot** of een eigen C++/Rust-kern. Voor een studentenprogramma is Three.js ruim voldoende.

### Architectuur (globaal)

```
┌─────────────────────────────────────────────┐
│  UI (React): balken, panelen, dialogen      │
├─────────────────────────────────────────────┤
│  Gereedschappen (tools)  ←→  Commando's     │
│  (muur, optrekken, ...)      (undo/redo)    │
├─────────────────────────────────────────────┤
│  Model (scene-data): objecten, lagen,       │
│  materialen, verdiepingen                   │
├──────────────────────┬──────────────────────┤
│  Viewport (Three.js) │  Render-studio       │
│  snel tekenen        │  (path tracer)       │
├──────────────────────┴──────────────────────┤
│  Geometrie-kern (Manifold, snapping)        │
├─────────────────────────────────────────────┤
│  Tauri: bestanden openen/opslaan, export    │
└─────────────────────────────────────────────┘
```

---

## 5. Planning in fases

| Fase | Wat | Duur (indicatie, 1–2 ontwikkelaars) |
|---|---|---|
| **0. Prototype** | Leeg 3D-veld, raster, navigatie, rechthoek tekenen + optrekken | 2–3 weken |
| **1. Basis-tekenen** | 8 hoofdgereedschappen, snapping met labels, maten typen, undo/redo, opslaan/openen | 6–8 weken |
| **2. Bouwen** | Muur, kamer, deur/raam, verdiepingen, dak | 4–6 weken |
| **3. Materialen & bibliotheek** | Verf-tool, materialenset, meubelbibliotheek, import/export | 3–4 weken |
| **4. Render-studio** | Sfeer-voorinstellingen, camerastandpunten, path tracer, opslaan | 3–4 weken |
| **5. Beginnersvriendelijk** | Lessen, sjablonen, hulpregel, foutmeldingen, testen met echte studenten | 3–4 weken |
| **6. Versie 1.0** | Installer, auto-update, bugfixes | 2 weken |
| **Later** | Lampen, zonnestand, video, tekeningen met maatvoering, samenwerken | doorlopend |

**Totaal tot versie 1.0:** ongeveer 6 maanden.

---

## 6. Testen met gebruikers

- Na elke fase 3–5 mensen laten proberen (student, scholier, iemand die nooit 3D gebruikt)
- Opdracht: "Teken een slaapkamer van 3×4 m met een raam en een bed" – meten hoe lang het duurt en waar ze vastlopen
- **Doel voor 1.0:** een beginner doet dit in onder de 10 minuten zonder hulp

---

## 7. Volgende stap

Beginnen met **Fase 0 (prototype)**: Tauri + React + Three.js project opzetten met een raster, camerabesturing en het tekenen + optrekken van een rechthoek. Daarmee zie je direct of de basis goed aanvoelt.
