// Engelse vertalingen (sleutel = Nederlandse tekst precies zoals in t()).
const en: Record<string, string> = {
  // ---------------------------------------------------------- meubels (library.ts)
  'Woonkamer': 'Living room',
  'Keuken': 'Kitchen',
  'Slaapkamer': 'Bedroom',
  'Werkplek': 'Workspace',
  'Badkamer': 'Bathroom',
  'Buiten': 'Outdoor',
  'Bank (3-zits)': 'Sofa (3-seat)',
  'Fauteuil': 'Armchair',
  'Salontafel': 'Coffee table',
  'Tv-meubel met tv': 'TV stand with TV',
  'Boekenkast': 'Bookcase',
  'Staande lamp': 'Floor lamp',
  'Kamerplant': 'House plant',
  'Eettafel': 'Dining table',
  'Stoel': 'Chair',
  'Keukenblok': 'Kitchen unit',
  'Koelkast': 'Fridge',
  'Tweepersoonsbed': 'Double bed',
  'Eenpersoonsbed': 'Single bed',
  'Nachtkastje': 'Bedside table',
  'Kledingkast': 'Wardrobe',
  'Bureau': 'Desk',
  'Bureaustoel': 'Desk chair',
  'Toilet': 'Toilet',
  'Wastafel': 'Washbasin',
  'Bad': 'Bathtub',
  'Douche': 'Shower',
  'Boom': 'Tree',
  'Struik': 'Bush',
  'Tuintafel': 'Garden table',
  'Auto': 'Car',
  'Persoon (1,75 m)': 'Person (1.75 m)',

  // ---------------------------------------------------------- materialen (materials.ts)
  'Muur': 'Wall', // ook objectnaam 'Muur 1', dus enkelvoud
  'Vloer': 'Floor',
  'Dak': 'Roof',
  'Baksteen rood': 'Red brick',
  'Baksteen geel': 'Yellow brick',
  'Baksteen antraciet': 'Dark grey brick',
  'Stucwerk wit': 'White plaster',
  'Beton': 'Concrete',
  'Houten gevel': 'Wood cladding',
  'Natuursteen': 'Natural stone',
  'Parket': 'Wood floor',
  'Donker eiken': 'Dark oak',
  'Tegels licht': 'Light tiles',
  'Tegels donker': 'Dark tiles',
  'Dakpannen rood': 'Red roof tiles',
  'Leien': 'Slate',
  'Zink / staal': 'Zinc / steel',
  'Gras': 'Grass',
  'Grind': 'Gravel',
  'Klinkers': 'Pavers',
  'Water': 'Water',

  // ---------------------------------------------------------- render-studio (studio.ts)
  'Zonnige dag': 'Sunny day',
  'Blauwe lucht, scherpe zon': 'Blue sky, bright sun',
  'Bewolkt': 'Overcast',
  'Zacht licht, geen harde schaduwen': 'Soft light, no hard shadows',
  'Avondzon': 'Evening sun',
  'Laag, warm licht en lange schaduwen': 'Low, warm light and long shadows',
  'Studio': 'Studio',
  'Witte achtergrond, zacht licht': 'White background, soft light',
  'Witte maquette': 'White model',
  'Alles wit, zoals een kartonnen model': 'Everything white, like a cardboard model',
  'Het plaatje kon niet gemaakt worden.': 'The image could not be made.',

  // ---------------------------------------------------------- plattegrond (plan.ts)
  'De muur bestaat niet meer.': 'The wall no longer exists.',
  'De opening is breder dan de muur.': 'The opening is wider than the wall.',
  'De opening steekt buiten de muur uit.': 'The opening sticks out past the end of the wall.',
  'De opening overlapt een andere opening.': 'The opening overlaps another opening.',
  'Ruimte {n}': 'Room {n}',
  '{name} – vloer': '{name} – floor',

  // ---------------------------------------------------------- model (store.ts)
  'Begane grond': 'Ground floor',
  '{n}e verdieping': 'Floor {n}',
  'Verdieping': 'Floor',
  'Standpunt': 'Viewpoint',
  'Vorm': 'Shape',
  'Model': 'Model',

  // ---------------------------------------------------------- bestanden (fileio.ts, models.ts)
  'Bouwblok-ontwerp': 'Bouwblok design',
  'Mijn ontwerp': 'My design',
  'Dit bestand kan ik niet lezen. Is het wel een Bouwblok-bestand (.bblok)?':
    "I can't read this file. Is it really a Bouwblok file (.bblok)?",
  'Dit is geen Bouwblok-bestand.': 'This is not a Bouwblok file.',
  'Kies een .glb-bestand. (Een .gltf met losse bestanden kan nog niet; zet hem eerst om naar .glb.)':
    "Choose a .glb file. (A .gltf with separate files doesn't work yet; convert it to .glb first.)",
  'Dit bestand is groter dan 15 MB. Kies een eenvoudiger model.': 'This file is larger than 15 MB. Choose a simpler model.',
  'Dit bestand kan ik niet lezen. Is het een geldig .glb-model?': "I can't read this file. Is it a valid .glb model?",
  'Het model leek in millimeters te zijn en is omgerekend naar meters.':
    'The model seemed to be in millimetres and has been converted to metres.',
  'Het model leek in centimeters te zijn en is omgerekend naar meters.':
    'The model seemed to be in centimetres and has been converted to metres.',

  // ---------------------------------------------------------- snappunten en openingen (geometry.ts)
  'Hoekpunt': 'Corner',
  'Midden van rand': 'Middle of edge',
  'Middelpunt': 'Centre',
  'Op de rand': 'On the edge',
  'Hoek van dak': 'Roof corner',
  'Nok': 'Ridge',
  'Midden van nok': 'Middle of ridge',
  'Hoogste punt': 'Highest point',
  'Deze muur is te kort voor deze opening.': 'This wall is too short for this opening.',
  'De opening is te hoog voor deze muur.': 'The opening is too tall for this wall.',
  'De opening past hier niet: te dicht bij het einde van de muur.': "The opening doesn't fit here: too close to the end of the wall.",
  'Hier zit al een deur of raam. Kies een andere plek.': 'There is already a door or window here. Choose another spot.',
};

export default en;
