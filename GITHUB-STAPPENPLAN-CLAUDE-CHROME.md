# Stappenplan: Bouwblok op GitHub zetten met Claude in Chrome

Dit plan heeft drie delen. Deel 1 en 3 doet Claude in Chrome op github.com.
Deel 2 doe je zelf in PowerShell, want Claude in Chrome kan geen bestanden van je pc versturen.

**Voor je begint:** log zelf in op github.com in Chrome. Claude in Chrome vult geen wachtwoorden in.

---

## Deel 1: repository maken (Claude in Chrome)

Open github.com in Chrome, open Claude in Chrome en plak dit:

```
Maak op GitHub een nieuwe repository voor mij. Ik ben al ingelogd.

1. Ga naar https://github.com/new
2. Repository name: bouwblok
3. Description: Bouwblok – eenvoudig 3D-ontwerpprogramma voor beginners
4. Zet de zichtbaarheid op Private.
5. Laat bij "Initialize this repository" ALLES uit: geen README, geen .gitignore, geen licentie.
   (Het project heeft al een eigen geschiedenis; een README hier geeft straks een conflict.)
6. Laat me de instellingen zien en vraag om bevestiging voordat je op "Create repository" klikt.
7. Geef me na het maken het HTTPS-adres van de repository
   (zoiets als https://github.com/MIJNNAAM/bouwblok.git) en mijn GitHub-gebruikersnaam.
```

Wil je de code openbaar maken? Vervang dan in stap 4 `Private` door `Public`.

---

## Deel 2: de code versturen (zelf, in PowerShell)

Open PowerShell in de projectmap en voer deze twee regels uit.
Gebruik het adres dat Claude in Chrome je gaf:

```powershell
git remote add origin https://github.com/MIJNNAAM/bouwblok.git
```

```powershell
git push -u origin main
```

De eerste keer opent er een venster om in te loggen bij GitHub. Log daar zelf in.

---

## Deel 3: controleren of Windows- en Mac-versie gebouwd zijn (Claude in Chrome)

Wacht een paar minuten en plak dan dit in Claude in Chrome:

```
Ga naar mijn GitHub-repository https://github.com/MIJNNAAM/bouwblok en open het tabblad "Actions".

1. Zoek de nieuwste run van "Programma bouwen".
2. Vertel me of hij nog bezig is, gelukt is of mislukt is.
   - Nog bezig: wacht een minuut en kijk opnieuw (maximaal 15 minuten).
   - Mislukt: open de mislukte stap en vat de foutmelding voor me samen. Verander niets.
   - Gelukt: vertel me welke downloads er onder "Artifacts" staan
     (er horen er twee te zijn: Bouwblok-Windows en Bouwblok-macOS) en hoe groot ze zijn.
3. Download niets zonder het eerst aan mij te vragen.
```

---

## Later: een versie voor iedereen uitbrengen

1. Verhoog `version` in `package.json` (bijv. naar `0.2.0`) en maak een commit.
2. Voer in PowerShell uit:

```powershell
git tag v0.2.0
```

```powershell
git push --tags
```

3. Vraag Claude in Chrome daarna:

```
Open https://github.com/MIJNNAAM/bouwblok/releases en vertel me of release v0.2.0 er staat,
met een .exe (Windows) en een .dmg (Mac) als download. Wijzig niets.
```

Die Releases-pagina is de link die je aan anderen kunt geven om Bouwblok te downloaden.
