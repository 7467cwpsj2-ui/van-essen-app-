# Klanttekeningen – Van Essen Bouw & Onderhoud

Werkwijze om voor een klant snel een duidelijke schetstekening te maken van een verbouwing:
**bestaande situatie** en **nieuwe situatie** naast elkaar, A3 liggend, schaal 1:50.

## Wat de klant aanlevert (of wij verzamelen)
1. Een plattegrond met maten (bijv. Funda/Zibber-plattegrond, eigen schets of inmeting).
2. Een lijst met wat er moet gebeuren (muren slopen, deuren verplaatsen, wc/keuken, balken, kolommen, open vragen).

## Wat er op de tekening komt
- Twee plattegronden: bestaand (links) en nieuw (rechts), met maatketens in mm.
- Renvooi: baksteen (gearceerd), lichte scheidingswand, te slopen (grijs gestippeld),
  stalen balken (oranje/rood gestreept), stabiel punt/kolom (zwart blokje), nieuwe riolering (blauw gestippeld).
- Opmerkingen / open punten van de klant.
- Stempel met bedrijfsnaam **Van Essen Bouw & Onderhoud**, project, opdrachtgever, blad, datum, schaal, status CONCEPT,
  en de teksten "maten in het werk te controleren !" en "constructie volgens opgave constructeur !".

## Hoe je een nieuw project maakt
1. Kopieer `draw_pelikaan.py` naar `draw_<projectnaam>.py`.
2. Pas de geometrie aan (alles in meters, x = 0 binnenkant linker muur, y = 0 binnenkant voorgevel):
   - `shell()` – buitenmuren, voordeur, ramen, achterdeuren
   - `bestaand()` – huidige binnenwanden, trap, wc, keuken, schouw
   - `nieuw()` – te slopen wanden (`demolish`), nieuwe wanden (`light`), deuren (`door`), balken (`beam`), kolom P
   - maatketens (`dim_h` / `dim_v`), opmerkingen (`notes`) en stempelvelden (`fields`)
3. Draaien: `python3 draw_<projectnaam>.py <Projectnaam>_SO01_concept.pdf` (vereist `reportlab`).
4. Controleer het resultaat en lever het als PDF aan de klant.

## Let op
- Dit zijn **schetstekeningen** om de klant een beeld te geven, geen vergunnings- of uitvoeringstekeningen.
- Maten uit makelaarsplattegronden zijn indicatief; altijd in het werk controleren.
- Balken en kolommen worden alleen ingetekend; maatvoering/profiel volgens constructeur.

## Voorbeeld
- `Pelikaanstraat_29_SO01_concept.pdf` – verbouwing begane grond (wc naar voren, schouw weg, open keuken, balken 1–3 en kolom P).
