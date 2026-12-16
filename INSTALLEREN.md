# Bouwblok installeren

## Windows
1. Download **Bouwblok-Setup-0.1.0.exe** en dubbelklik erop.
2. Krijg je een blauw venster "Windows heeft uw pc beschermd"? Klik op **Meer info** → **Toch uitvoeren**.
   (Dat komt doordat Bouwblok nog niet digitaal ondertekend is; het programma is veilig.)
3. Volg de stappen. Bouwblok komt in het Startmenu en op het bureaublad.

## Mac
1. Download **Bouwblok-0.1.0-mac.dmg** en open het.
2. Sleep **Bouwblok** naar de map **Apps** (Applications).
3. De eerste keer: open de map Apps, **klik met rechts (of Control-klik) op Bouwblok → Open → Open**.
   Lukt dat niet (nieuwere macOS)? Ga naar **Systeeminstellingen → Privacy en beveiliging** en klik onderaan op **Open toch**.
   (Ook hier: Bouwblok is nog niet ondertekend bij Apple.)

Bouwblok werkt op Macs met een Apple-chip (M1 en nieuwer) en op oudere Macs met Intel.

## Bestanden
Ontwerpen bewaar je als **.bblok**-bestand. Dubbelklik op zo'n bestand en het opent in Bouwblok.
Je werk wordt ook tussentijds bewaard: sluit je Bouwblok per ongeluk, dan staat het er de volgende keer weer.

## Claude laten meewerken (optioneel)
Heb je de Claude-app? Dan kan Claude in Bouwblok voor je tekenen, bijvoorbeeld een plattegrond van een foto overnemen.
1. Klik in Bouwblok rechtsonder op **Claude** → **Automatisch instellen in de Claude-app**.
2. Sluit de Claude-app helemaal af en start hem opnieuw.
3. Klik in Bouwblok op **Claude** → **Koppeling aanzetten**.
4. Vraag Claude bijvoorbeeld: *"Teken in Bouwblok een huis van 8 bij 6 meter met twee slaapkamers."*

---

## Voor de maker: een nieuwe versie bouwen
- **Windows** (op deze pc): `npm run dist:win` → `release/Bouwblok-Setup-<versie>.exe`
- **Mac**: kan alleen op een Mac (`npm run dist:mac`), of automatisch via GitHub:
  zet het project in een GitHub-repository; de bouwopdracht `.github/workflows/programma-bouwen.yml`
  bouwt dan bij elke push de Windows- én Mac-versie (te downloaden onder **Actions → Artifacts**).
  Met een versie-tag (`git tag v0.2.0` + `git push --tags`) komen ze ook als downloads bij een **Release**.
- **Eenmalig het project op GitHub zetten** (git en de eerste commit staan al klaar):
  1. Log in op github.com en kies **New repository**. Geef het een naam (bijv. `bouwblok`),
     vink níets aan bij "Initialize" (geen README, geen .gitignore) en klik **Create repository**.
     Kies *Private* als je de code niet openbaar wilt maken.
  2. Voer in deze map uit (vervang `JOUWNAAM` door je GitHub-gebruikersnaam):
     ```
     git remote add origin https://github.com/JOUWNAAM/bouwblok.git
     git push -u origin main
     ```
     Bij de eerste keer opent er een venster om in te loggen bij GitHub.
  3. Ga op GitHub naar **Actions**: na ± 10 minuten staan daar `Bouwblok-Windows` en `Bouwblok-macOS` klaar om te downloaden.
  4. Een versie voor iedereen: verhoog `version` in `package.json`, commit, en voer uit
     `git tag v0.1.0` en `git push --tags`. De installatieprogramma's komen dan onder **Releases**.
- Verhoog eerst `version` in `package.json`.
- Programma testen zonder installeren: `npm run app`.
- Om de waarschuwingen van Windows en Mac weg te krijgen is ondertekening nodig:
  een code-ondertekeningscertificaat voor Windows en een Apple Developer-account (± € 99 per jaar) voor de Mac.
