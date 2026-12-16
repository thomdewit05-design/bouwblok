// Engelse vertalingen (sleutel = Nederlandse tekst precies zoals in t()).
const en: Record<string, string> = {
  // ---- algemeen (Tool.ts, Viewport.ts)
  'Maat': 'Size',
  'Dit gereedschap gebruikt geen maat.': "This tool doesn't use a size.",
  'Oorsprong': 'Origin',
  'Op vlak': 'On face',
  'Hulppunt': 'Guide point',
  'Kruising hulplijnen': 'Guide crossing',
  'Op hulplijn': 'On guide',
  'Langs rode as': 'Along red axis',
  'Langs groene as': 'Along green axis',

  // ---- tekenen (draw.ts)
  'Klik het tweede hoekpunt, of typ de maten (bijv. 3;4) en druk op Enter. Esc = stoppen.':
    'Click the second corner, or type the size (e.g. 3;4) and press Enter. Esc = stop.',
  'Klik het eerste hoekpunt, op de grond of bovenop een object.': 'Click the first corner, on the ground or on top of an object.',
  'Breedte; diepte': 'Width; depth',
  'Hier kun je niet tekenen. Klik op de grond of bovenop een object.': "You can't draw here. Click on the ground or on top of an object.",
  'Die maat begrijp ik niet. Typ bijvoorbeeld 3;4 of 350cm;2m.': "I don't understand that size. Type for example 3;4 or 350cm;2m.",
  'Klik eerst het eerste hoekpunt, typ daarna de maten.': 'Click the first corner first, then type the size.',
  'De rechthoek was te klein. Klik twee verschillende hoekpunten.': 'The rectangle was too small. Click two different corners.',
  'Rechthoek gemaakt. Tip: kies Optrekken (P) om er een blok van te maken.':
    'Rectangle made. Tip: choose Push/Pull (P) to turn it into a block.',
  'Beweeg naar buiten en klik, of typ de straal (bijv. 1,5) en druk op Enter. Esc = stoppen.':
    'Move outwards and click, or type the radius (e.g. 1.5) and press Enter. Esc = stop.',
  'Klik het middelpunt van de cirkel, op de grond of bovenop een object.':
    'Click the center of the circle, on the ground or on top of an object.',
  'Straal': 'Radius',
  'Die maat begrijp ik niet. Typ de straal, bijvoorbeeld 1,5 of 75cm.':
    "I don't understand that size. Type the radius, for example 1.5 or 75cm.",
  'Klik eerst het middelpunt, typ daarna de straal.': 'Click the center first, then type the radius.',
  'De cirkel was te klein. Beweeg verder van het middelpunt.': 'The circle was too small. Move further from the center.',
  'Cirkel gemaakt. Met Optrekken (P) maak je er een cilinder van.': 'Circle made. Use Push/Pull (P) to turn it into a cylinder.',
  'Klik het eerste punt van je vorm, op de grond of bovenop een object.':
    'Click the first point of your shape, on the ground or on top of an object.',
  'Klik het volgende punt, of typ een lengte en druk op Enter. Backspace = laatste punt weg, Esc = stoppen.':
    'Click the next point, or type a length and press Enter. Backspace = remove last point, Esc = stop.',
  'Klik op het beginpunt of druk op Enter om de vorm te sluiten. Backspace = laatste punt weg.':
    'Click the start point or press Enter to close the shape. Backspace = remove last point.',
  'Beginpunt – klik om te sluiten': 'Start point – click to close',
  'Die lengte begrijp ik niet. Typ bijvoorbeeld 2,4 of 240cm.': "I don't understand that length. Type for example 2.4 or 240cm.",
  'Klik eerst het eerste punt, beweeg in de richting van de lijn en typ dan de lengte.':
    'Click the first point first, move in the direction of the line, then type the length.',
  'Beweeg de muis eerst in de richting waarin de lijn moet lopen.': 'First move the mouse in the direction the line should go.',
  'Lijnen van één vorm mogen elkaar niet kruisen. Kies een ander punt.':
    "Lines of one shape can't cross each other. Choose another point.",
  'Een vorm heeft minstens drie punten nodig.': 'A shape needs at least three points.',
  'De vorm kan zo niet gesloten worden: de lijnen zouden elkaar kruisen.':
    "The shape can't be closed like this: the lines would cross.",
  'Deze vorm is te smal. Zet de punten verder uit elkaar.': 'This shape is too narrow. Place the points further apart.',
  'Vorm gemaakt. Met Optrekken (P) maak je er een 3D-vorm van.': 'Shape made. Use Push/Pull (P) to turn it into a 3D shape.',

  // ---- bouwen (build.ts)
  'Klik het beginpunt van de muur (hart van de muur). Dikte {t}, hoogte {h} – rechts aan te passen.':
    'Click the start point of the wall (center line of the wall). Thickness {t}, height {h} – change these on the right.',
  'Klik het volgende punt, of typ een lengte en druk op Enter. Backspace = laatste stuk weg, Esc = klaar.':
    'Click the next point, or type a length and press Enter. Backspace = remove last part, Esc = done.',
  'Klik op het beginpunt om de muren rond te maken, of druk op Enter of Esc als je klaar bent.':
    'Click the start point to close the walls, or press Enter or Esc when you are done.',
  'Beginpunt – klik om rond te maken': 'Start point – click to close',
  'Hier kun je geen muur beginnen. Klik op de grond of bovenop een object.':
    "You can't start a wall here. Click on the ground or on top of an object.",
  'Die lengte begrijp ik niet. Typ bijvoorbeeld 4,5 of 450cm.': "I don't understand that length. Type for example 4.5 or 450cm.",
  'Klik eerst het beginpunt, beweeg in de richting van de muur en typ dan de lengte.':
    'Click the start point first, move in the direction of the wall, then type the length.',
  'Beweeg de muis eerst in de richting waarin de muur moet lopen.': 'First move the mouse in the direction the wall should go.',
  '1 muur gemaakt. Met Deur/raam (D) zet je er openingen in, met Dak (A) een dak erop.':
    '1 wall made. Use Door/window (D) to add openings, and Roof (A) to put a roof on it.',
  '{n} muren gemaakt. Met Deur/raam (D) zet je er openingen in, met Dak (A) een dak erop.':
    '{n} walls made. Use Door/window (D) to add openings, and Roof (A) to put a roof on them.',
  'Klik de tegenoverliggende hoek, of typ de binnenmaat (bijv. 4;3,5) en druk op Enter. Esc = stoppen.':
    'Click the opposite corner, or type the inside size (e.g. 4;3.5) and press Enter. Esc = stop.',
  'Klik de eerste hoek van de kamer (binnenkant van de muren). De muren komen er vanzelf omheen.':
    'Click the first corner of the room (inside of the walls). The walls are added around it automatically.',
  'Binnenmaat': 'Inside size',
  'Kamer {n} – muur {i}': 'Room {n} – wall {i}',
  'Kamer {n} – vloer': 'Room {n} – floor',
  'Kamer {n} gemaakt: vloer en 4 muren, binnenmaat {w} × {d}. Zet er met Deur/raam (D) deuren en ramen in.':
    'Room {n} made: floor and 4 walls, inside size {w} × {d}. Use Door/window (D) to add doors and windows.',
  'Beweeg over een muur en klik om een deur te plaatsen. Deur of raam en de maten kies je rechts (of typ breedte;hoogte).':
    'Move over a wall and click to place a door. Choose door or window and the sizes on the right (or type width;height).',
  'Beweeg over een muur en klik om een raam te plaatsen. Deur of raam en de maten kies je rechts (of typ breedte;hoogte).':
    'Move over a wall and click to place a window. Choose door or window and the sizes on the right (or type width;height).',
  'Breedte; hoogte': 'Width; height',
  'Breedte; hoogte; borstwering': 'Width; height; sill height',
  'Klik op een muur om er een deur in te zetten. Nog geen muren? Gebruik Muur (W) of Kamer (K).':
    'Click on a wall to put a door in it. No walls yet? Use Wall (W) or Room (K).',
  'Klik op een muur om er een raam in te zetten. Nog geen muren? Gebruik Muur (W) of Kamer (K).':
    'Click on a wall to put a window in it. No walls yet? Use Wall (W) or Room (K).',
  'Deur geplaatst in {wall}. De maten en de plek pas je aan bij Eigenschappen (selecteer de muur).':
    'Door placed in {wall}. Change its size and position in Properties (select the wall).',
  'Raam geplaatst in {wall}. De maten en de plek pas je aan bij Eigenschappen (selecteer de muur).':
    'Window placed in {wall}. Change its size and position in Properties (select the wall).',
  'Die maat begrijp ik niet. Typ bijvoorbeeld 0,9;2,1 (breedte;hoogte).':
    "I don't understand that size. Type for example 0.9;2.1 (width;height).",
  'Nieuwe maat voor de deur ingesteld. Klik op een muur om hem te plaatsen.': 'New door size set. Click on a wall to place it.',
  'Nieuwe maat voor het raam ingesteld. Klik op een muur om hem te plaatsen.': 'New window size set. Click on a wall to place it.',
  'midden': 'center',
  'Klik op een muur of een blok om er een dak op te zetten.': 'Click on a wall or a block to put a roof on it.',
  'Dak geplaatst. Soort, helling en overstek kun je bij Eigenschappen nog veranderen.':
    'Roof placed. You can still change type, slope and overhang in Properties.',

  // ---- veranderen (modify.ts)
  'Diameter': 'Diameter',
  'Beweeg over een vlak – bovenkant of zijkant – en klik om het op te trekken of te verschuiven.':
    'Move over a face – top or side – and click to push/pull or shift it.',
  'Beweeg de muis omhoog of omlaag en klik, of typ de hoogte (bijv. 2,6) en druk op Enter.':
    'Move the mouse up or down and click, or type the height (e.g. 2.6) and press Enter.',
  'Beweeg de muis om de zijkant te verschuiven en klik, of typ de nieuwe {size} en druk op Enter.':
    'Move the mouse to shift the side and click, or type the new {size} and press Enter.',
  'Even hoog als {name}': 'Same height as {name}',
  'Die maat begrijp ik niet. Typ bijvoorbeeld 2,6 of 260cm.': "I don't understand that size. Type for example 2.6 or 260cm.",
  'Klik eerst op een vlak om het op te trekken.': 'First click on a face to push/pull it.',
  'Beweeg en klik om neer te zetten, of typ een afstand. Pijltjes: → langs rood, ← langs groen, ↑ omhoog/omlaag, ↓ vrij.':
    'Move and click to put it down, or type a distance. Arrows: → along red, ← along green, ↑ up/down, ↓ free.',
  'Klik op een object (of een selectie) en verplaats het. Houd Ctrl ingedrukt bij het klikken om een kopie te maken.':
    'Click on an object (or a selection) and move it. Hold Ctrl while clicking to make a copy.',
  'Afstand': 'Distance',
  'Omhoog/omlaag': 'Up/down',
  'Die afstand begrijp ik niet. Typ bijvoorbeeld 2 of 50cm.': "I don't understand that distance. Type for example 2 or 50cm.",
  'Klik eerst op een object en beweeg in de richting waarin het moet.':
    'First click on an object and move in the direction it should go.',
  'Beweeg de muis rond en klik, of typ het aantal graden (positief = tegen de klok in). Shift = per 1°.':
    'Move the mouse around and click, or type the number of degrees (positive = counterclockwise). Shift = steps of 1°.',
  'Klik op een object (of een selectie) om het om zijn middelpunt te draaien.':
    'Click on an object (or a selection) to rotate it around its center.',
  'Graden': 'Degrees',
  'Typ het aantal graden, bijvoorbeeld 45 of -90.': 'Type the number of degrees, for example 45 or -90.',
  'Klik eerst op het object dat je wilt draaien.': 'First click on the object you want to rotate.',
  'Beweeg van het object af om te vergroten, ernaartoe om te verkleinen. Klik, of typ een factor (bijv. 2 of 50%).':
    'Move away from the object to make it bigger, towards it to make it smaller. Click, or type a factor (e.g. 2 or 50%).',
  'Klik op een object (of een selectie) om het in zijn geheel groter of kleiner te maken. Eén maat veranderen? Gebruik Optrekken op een zijkant.':
    'Click on an object (or a selection) to make the whole thing bigger or smaller. Want to change just one size? Use Push/Pull on a side.',
  'Factor': 'Factor',
  'Typ een factor, bijvoorbeeld 2 (twee keer zo groot) of 50%.': 'Type a factor, for example 2 (twice as big) or 50%.',
  'Klik eerst op het object dat je wilt schalen.': 'First click on the object you want to scale.',
  '{n} objecten': '{n} objects',

  // ---- selecteren, meten, verf (misc.ts)
  'Klik op een object om het te selecteren. Shift+klik = erbij of eraf. Sleep over een lege plek voor een selectiekader. Ctrl+A = alles.':
    'Click on an object to select it. Shift+click = add or remove. Drag over an empty spot for a selection box. Ctrl+A = everything.',
  '{n} objecten geselecteerd. Verplaatsen, Draaien en Schalen werken nu op allemaal.':
    '{n} objects selected. Move, Rotate and Scale now work on all of them.',
  'Klik het tweede punt (Shift+klik = daar een hulplijn). Of beweeg in een richting en typ een afstand om op die afstand een hulplijn te zetten.':
    'Click the second point (Shift+click = put a guide there). Or move in a direction and type a distance to put a guide at that distance.',
  '{result} Klik opnieuw voor een nieuwe meting.': '{result} Click again for a new measurement.',
  'Klik twee punten om de afstand te meten. De muis springt naar hoekpunten en hulplijnen.':
    'Click two points to measure the distance. The mouse snaps to corners and guides.',
  'Hulplijn op': 'Guide at',
  'Typ een afstand, bijvoorbeeld 1,2 of 120cm.': 'Type a distance, for example 1.2 or 120cm.',
  'Klik eerst een beginpunt, beweeg in een richting en typ dan de afstand voor de hulplijn.':
    'Click a start point first, move in a direction, then type the distance for the guide.',
  'Beweeg de muis eerst in de richting waarin de hulplijn moet komen.': 'First move the mouse in the direction the guide should go.',
  'Hulplijnen gezet (rood en groen door het punt). De muis springt er nu naartoe bij het tekenen.':
    'Guides added (red and green through the point). The mouse now snaps to them while drawing.',
  'breedte {v}': 'width {v}',
  'diepte {v}': 'depth {v}',
  'hoogte {v}': 'height {v}',
  'Afstand: {d}.': 'Distance: {d}.',
  'Kies rechts een materiaal of kleur en klik op een object om het te verven. Alt + klik = overnemen van een object.':
    'Choose a material or color on the right and click an object to paint it. Alt + click = copy from an object.',
  'Materiaal van {name} overgenomen.': 'Copied material from {name}.',
  'Kleur van {name} overgenomen.': 'Copied color from {name}.',
  'Meubels en geïmporteerde modellen houden hun eigen kleuren.': 'Furniture and imported models keep their own colors.',

  // ---- meubels (place.ts)
  'Klik om {name} neer te zetten. Bij een muur gaat hij er vanzelf tegenaan. Tab = draaien, Alt = niet tegen de muur.':
    'Click to place: {name}. Near a wall it moves against it automatically. Tab = rotate, Alt = not against the wall.',
  'Klik om het meubel neer te zetten. Bij een muur gaat hij er vanzelf tegenaan. Tab = draaien, Alt = niet tegen de muur.':
    'Click to place the furniture. Near a wall it moves against it automatically. Tab = rotate, Alt = not against the wall.',
  'Breedte; diepte; hoogte': 'Width; depth; height',
  'Tegen de muur': 'Against the wall',
  'Kies rechts eerst een meubel en klik dan op de vloer.': 'First choose a piece of furniture on the right, then click on the floor.',
  '{name} geplaatst ({w} × {d}). Klik nog eens voor er nog een, of kies Selecteren (V).':
    '{name} placed ({w} × {d}). Click again for another one, or choose Select (V).',
  'Typ de maat als breedte;diepte;hoogte, bijvoorbeeld 2;0,9;0,8.': 'Type the size as width;depth;height, for example 2;0.9;0.8.',
  'Het volgende {name} wordt {size} m.': 'The next {name} will be {size} m.',
};

export default en;
