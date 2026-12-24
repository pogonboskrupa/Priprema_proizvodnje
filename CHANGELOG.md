# Changelog — Priprema Proizvodnje

Verzioniranje: `MAJOR.MINOR.PATCH`
- **PATCH** (1.0.x) — ispravke bugova, sitne izmjene UI-a, dodavanje polja
- **MINOR** (1.x.0) — nova funkcionalna cjelina, refaktoring, promjena sheme
- **MAJOR** (x.0.0) — kompletna promjena arhitekture ili platforme

Patch ide od 1.0.0 → 1.0.1 → ... → 1.0.9 → 1.1.0 (minor).

Nakon 9 u zadnjem broju raste srednji (1.6.9 → 1.7.0), a nakon 1.9.9 ide 2.0.0.

Gdje promijeniti verziju: `lib/version.ts`, konstanta `VERSION`.

---

## [2.0.2] — 2026-12-24

### Arhiva godina, faza 4 (plan u unosu i izvještajima)
- **Unos rada** (brzi unos, Unos rada, Unos učinka, Šihtarica, izmjena unosa): prvo se nude odjeli iz plana te godine, zatim nezavršeni iz prošle sječe, a ostali su u grupi "Nisu u planu"
- Odjel završen u prošlom planu više se ne predlaže sam; ispod izbora piše kad rad ne ide u plan te godine
- Brzi unos na početku novog plana nudi odjele dodijeljene projektantu
- **Izvještaji → Učinak po odjelu:** površina, preostalo i napredak računaju se po planu te sječe, a ne preko svih godina; uz odjel piše za koju je sječu
- **Moji odjeli:** učinak i procenat su iz trenutnog plana odjela
- **Treba pažnju (Šef):** broj nezavršenih odjela bez projektanta, za tekući i naredni plan

## [2.0.1] — 2026-12-24

### Plan doznake za kasnije godine
- Uz izbor godine nova lista **Kasnije godine**: plan se može praviti do 10 godina unaprijed; uz godinu piše koliko odjela već ima
- Lista "Nisu u planu" pokazuje sve planove odjela, da se isti odjel ne planira dva puta
- Prenos nezavršenih se nudi samo iz plana koji je već počeo
- Odjeli iz kasnijih planova pojave se projektantu u Moji odjeli tek kad dođe njihova godina doznake
- Arhiva godina prikazuje i kasnije godine koje imaju plan

## [2.0.0] — 2026-12-24

### Arhiva godina, faza 3 (zaključavanje i plan naspram ostvarenog)
- Novi podtab **Arhiva godina**: sve godine jedna do druge (završeni odjeli, ha, %, stabala, vlake, m³), a klik na godinu daje njene odjele; Excel i štampa
- **Zaključavanje plana** prošle godine po šumariji (vodeći projektant ili Šef); otključava samo Šef sektora
- Pri zaključavanju se zapisuje stanje svakog odjela, pa kasnija izmjena površine, projektanta ili unosa ne mijenja arhivu
- Zaključan plan je samo za pregled u Odjelima, Planu doznake i Realizaciji; ni rješenja u Moji odjeli se ne mogu mijenjati
- Doznaka završena u januaru računa se u stari plan dok odjel nije u novom

## [1.9.9] — 2026-12-24

### Arhiva godina, faza 2 (priprema novog plana)
- **Zalijepi iz Excela:** GJ, odjel, ha, četinari, lišćari i projektant za cijeli plan odjednom, s pregledom prije snimanja; neispravni redovi ostaju za popravku
- **Nezavršeni iz prošle sječe:** u novi plan ide samo ostatak (ha iz unosa, m³ = plan − realizacija), s mogućnošću ispravke; stara godina se ne mijenja
- Lista se snima kao jedan upis: ili sve ili ništa
- Površina ostatka važi samo za taj plan; ispravka ne dira ranije godine
- Odjeli nose oznaku "ostatak iz 2027" odnosno "ostatak ide u 2028"
- Ispravka: "1.480" upisano kao m³ u Planu doznake čita se kao 1480, a ne 1,48

## [1.9.8] — 2026-12-24

### Arhiva godina, faza 1 (plan po godini sječe)
- Izbor godine je zajednički za Odjele, Plan doznake i Realizaciju: "Sječa 2028 · doznaka 2027"; starije godine su u listi
- Svaka godina ima **svoje odjele, projektanta i status** doznake i vlaka; nova godina kreće prazna, a prošla ostaje kakva je bila
- "Nisu u planu": više postojećih odjela dodaje se u plan odjednom; odjel se može i ukloniti iz plana jedne godine
- Upis odjela koji već postoji samo ga dodaje u plan, bez greške i bez promjene površine
- Moji odjeli i Pregled odjela prikazuju za koju sječu je odjel u planu; rješenje se vodi po godini
- Arhiviranje korisnika oslobađa odjele samo u tekućim i budućim planovima
- Dosadašnji podaci važe kao doznaka 2026 (sječa 2027); ništa se ne prebacuje

## [1.9.7] — 2026-12-24

### Pomoćni radnici
- Zbirovi (T, K, GO, B, N, O, Σ) stoje uz desni rub tabele dok se dani skrolaju (od 1024 px)

## [1.9.6] — 2026-12-23

### Širi i pregledniji prikaz na računaru
- Radna površina do 1800 px (ranije 1400)
- **Šihtarica** (od 1280 px): dani lijevo, zbirovi, godišnji i rekapitulacija desno
- **Unos učinka**: kartica po projektantu, u više stupaca, s oznakom upisano / nije upisano
- **Pregled odjela** (od 1536 px): dnevnik rada u desnom stupcu
- **Kalendar → Pregled**: čitljivi sati (bez žutog teksta); tabele jedna uz drugu na širokom ekranu
- Postavke → Profil u tri stupca; Realizacija i Početna vodećeg s više kartica u redu
- Uklonjeno duplo dugme "Štampaj" u Izvještajima

## [1.9.5] — 2026-12-23

### Redizajn, faza 5 (pregled za Šefa sektora)
- Nova početna **Pregled sektora**: doznaka, stabala, vlake i "upisalo danas"; izbor šumarije i mjeseca u zaglavlju
- Tabela šumarija sa zbirom za sektor; odabirom šumarije prikazuju se njeni projektanti, odjeli i plan doznake
- **Treba pažnju**: ko kasni s unosom, neunesen plan doznake, otvoren prošli mjesec, šumarija bez vodećeg
- Radni dani i odsustva za sektor su u Izvještaji → po šumarijama
- "Kasni s unosom" više ne računa praznike kao radne dane

### Elaborat
- Preko cijele širine i visine ekrana (i na velikim monitorima)

## [1.9.4] — 2026-12-23

### Redizajn, faza 4 ("Tim" za vodećeg projektanta)
- Nova stranica **Tim**: sedmica cijelog tima u jednoj tabeli (projektanti / pomoćni radnici / šoferi), sa zbirom ha, stabala i km
- Klik na ćeliju upisuje za tu osobu i dan; "Upiši svima koji čekaju" (Teren, Kancelarija, Praznik) uz potvrdu
- Na telefonu: izbor dana, ko je upisao, a ko još čeka
- Word sedmični izvještaj direktno sa stranice Tim
- "Unos učinka" i "Pomoćni radnici" su sada podtabovi Tima (URL-ovi su isti)

## [1.9.3] — 2026-12-23

### Redizajn, faza 3 (meni i grupisanje ekrana)
- **Kalendar** je pogled uz Šihtaricu (Šef sektora: uz Izvještaje); **Statistika** uz Izvještaje. URL-ovi su isti.
- Meni po ulogama:
  - projektant: Danas, Šihtarica, Izvještaji, Moji odjeli, Elaborat, Postavke
  - vodeći projektant: Početna, Unos učinka, Šihtarica, Plan doznake, Izvještaji, Pomoćni radnici, Elaborat, Postavke
  - Šef sektora: Pregled, Plan doznake, Izvještaji, Elaborat, Postavke
- "Unos rada" više nije u meniju: upis ide kroz ＋, a puna forma se otvara iz njega (drugi dan → Unos rada); Početna vodećeg ima "Upiši moj dan"
- **Veliki ekrani (od 1280 px): meni sa strane** umjesto gornje trake; boje iz Editora ("Gornja traka") vrijede i za njega
- Šef sektora u Kalendaru više nema podtab Pomoćni radnici

## [1.9.2] — 2026-12-22

### Redizajn, faza 1 (temelj)
- Nova paleta: tamnija "šumska" zelena za trake i dugmad, svjetlija "papirna" podloga, narandžasta rezervisana za upis; Teren je sada smeđ
- **Pločica odjela** (veliki broj + GJ) u brzom unosu, na ekranu "Danas" i u karticama odjela na Početnoj
- Brojevi u bosanskom zapisu (2.466 · 4,4) i na uređajima koji nemaju bosanske postavke; datumi dd.MM.yyyy
- Cifre iste širine u cijeloj aplikaciji

### Redizajn, faza 2 (projektant)
- **Početna → "Danas":** današnji upis (s prijedlogom "kao zadnji put"), traka sedmice (dodir na dan otvara upis), zbir ha / stabala / km vlake za sedmicu ili mjesec, dani koji fale, mjesec i GO
- **Brzi unos** (dugme **＋ Upiši** u donjoj traci i u gornjem meniju): vrsta, odjel kao pločica, veliki − / + za brojeve, ista pravila kao Unos rada; dostupan projektantima i vodećim projektantima
- **Donja traka projektanta:** Danas · Šihtarica · ＋ · Izvještaji · Više (Kalendar i Unos rada su pod "Više"); operater: Danas · Učinak · ＋ · Šihtarica
- Editor: novo polje boje "Dugme ＋ Upiši"

## [1.9.1] — 2026-12-22

- **Odjeli i Plan doznake:** klik na zaglavlje kolone sortira odjele (uzlazno → silazno → zadani redoslijed), unutar svake gospodarske jedinice. Odjeli: broj, površina, projektant, doznaka, vlake, zadnji rad, projektanti, unosi. Plan doznake: odjel, ha, plan i realizacija (četinari, lišćari), napredak.
- Naslov stranice "Plan sječe" usklađen s nazivom taba: "Plan doznake"

## [1.9.0] — 2026-12-21

### Novo
- **Postavke → Editor (Šef sektora):** uređivanje izgleda aplikacije s pregledom uživo
  - **Gornja traka:** podloga, boja slova, oznaka aktivne stranice, neprozirnost podloge
  - **Donja traka (mobitel):** podloga, boja neaktivnih i aktivne stavke, neprozirnost
  - **Dugmad:** boja, boja slova, neprozirnost, oblik (oštri / blago zaobljeno / zaobljeno / pilula) i dizajn (puna boja / samo obrub / blaga podloga)
  - **Po profilima:** Svi korisnici, Šef sektora, Vodeći projektanti, Projektanti, Operateri, Šihteri ili pojedinačni korisnik; prednost ima najuži profil (korisnik → operater/šihter → uloga → svi)
  - Promjena se odmah primjenjuje kod svih otvorenih aplikacija; bez sačuvanog izgleda aplikacija ostaje kakva je bila

## [1.8.9] — 2026-12-21

- **Šihtarica (pojedinačni korisnici):** tabovi **Moja sedmica** i **Moj mjesec** (sedmični i mjesečni izvještaj o radu: stabala, hektara, vlake km, radni dani po danima/kategorijama; Word i štampa). Do sada su ih imali samo admin, šihter i korisnici s pravom "Izvještaji svih". Pojedinac vidi isključivo svoj red — tuđi unosi se za njega ne učitavaju.

## [1.8.8] — 2026-12-13

- **Šoferi posebno:** u Pomoćni radnici → Radnici šoferi su zasebna grupa "Šoferi" na kraju liste; u matrici pregleda su iza razdvajajućeg reda "Šoferi", a u šihtarici radnika iza pomoćnih radnika (zasebna grupa u izboru).
- **Bez projektanta za šofera:** pri dodavanju šofera nema izbora "Radi s projektantom", u spisku nema izbora projektanta uz šofera, a pri prebacivanju radnika u šofera veza s projektantom se briše.

## [1.8.7] — 2026-12-13

- **Pomoćni radnici:** izbor uloge **Šofer** ili Pomoćni radnik (zadano) pri dodavanju i uređivanju radnika; šofer ima oznaku "Šofer" u spisku, matrici pregleda i šihtarici radnika, a Excel izvoz ima kolonu "Uloga". Pretraga prepoznaje i "šofer".

## [1.8.6] — 2026-11-30

- **Šihtarica:** državni praznik na radni dan (pon–pet) sada ulazi u zbir dana mjeseca kao plaćen dan bez toplog obroka (novembar 2026.: 21 umjesto 20). Kartica "Popunjeno" ga broji kao popunjen, rekapitulacija ima red "Praznik" (plaćen, bez toplog obroka) i zbir "Ukupno plaćenih dana", a u listi dana stoji "plaćen dan, bez toplog obroka".

## [1.8.5] — 2026-11-27

- **Pomoćni radnici:** nova vrsta dana "Neopravdan" (oznaka N, tipka `n`, fuksija) uz Teren, Kancelariju, Godišnji, Bolovanje i Ostalo — u šihtarici pomoćnih radnika (Pomoćni radnici i Kalendar), matrici pregleda, spisku radnika i izvozu. Računa se kao popunjen dan.

## [1.8.4] — 2026-11-26

- **Next.js** 16.4.3 → 16.4.6 (ispravke sigurnosnih ranjivosti u 16.0–16.4.4), `eslint-config-next` usklađen. `npm audit` za Next više ne prijavljuje ništa; ostaju 3 moderate nalaza u razvojnom alatu `@capacitor/cli`.

## [1.8.3] — 2026-11-26

- **Nova vrsta rada "Praznik"** u izboru uz Teren, Kancelariju, Godišnji... (Unos rada, Unos učinka, Šihtarica — dnevni unos i popunjavanje perioda). Cjelodnevno je odsustvo: ne ulazi u radne dane, može se upisati unaprijed do kraja mjeseca, a u mjesečnom izvještaju se broji u koloni PRAZ. (zajedno s državnim praznicima bez unosa)

## [1.8.2] — 2026-11-26

- **Praznici:** bajrami uklonjeni iz popisa praznika (korisnik ih sam upisuje); ostaju državni praznici (1. i 2. 1., 1. 3., 1. i 2. 5., 25. 11.) i oznaka "Praznik — …" u Unosu učinka i Unosu rada

## [1.8.1] — 2026-11-25

- **Praznici:** dodani Ramazanski bajram i Kurban-bajram (prvi dan, 2026–2030; datumi su proračun i treba ih svake godine provjeriti u `lib/praznici.ts`); 25.11. i 1. maj već su bili u popisu
- **Unos učinka i Unos rada:** oznaka "Praznik — …" uz datum; bajrami se računaju kao praznik i u šihtarici, mjesečnom izvještaju (kolona PRAZ.) i višednevnom unosu

## [1.8.0] — 2026-11-23

- **Unos učinka:** subota i nedjelja se zadano ne prikazuju (strelice ‹ › ih preskaču, a ako je danas vikend otvara se petak). Uključivanjem "Prikaži vikend" vide se oba dana; ručni odabir subote ili nedjelje u kalendaru ga uključuje sam.

## [1.7.9] — 2026-11-02

- **Uredi korisnika:** uz korisničko ime i PIN, admin (za sve) i vodeći projektant (za svoju šumariju) sada mogu mijenjati i ime i prezime; vlastita promjena odmah osvježava sesiju

## [1.7.8] — 2026-11-02

- **Šef sektora:** uklonjeni Unos učinka, Šihtarica i Pomoćni radnici iz menija (i Unos rada, koji već nije bio); direktno otvaranje tih stranica vraća na Početnu; prečica "Unos učinka" uklonjena s Početne. Meni: Početna, Izvještaji, Statistika, Kalendar, Plan doznake, Elaborat, Postavke.

## [1.7.7] — 2026-11-02

- **Meni:** Odjeli, Plan sječe i Realizacija spojeni u jedan tab "Plan doznake" s podtabovima Odjeli (zadani), Plan doznake (ranije Plan sječe) i Realizacija; tab ostaje aktivan i na pregledu pojedinog odjela. URL-ovi stranica su isti.
- Gornji meni se na širim ekranima (od ~1400 px) sada u cijelosti stavlja u jedan red

## [1.7.6] — 2026-11-02

- **Unos učinka:** vodeći projektanti se više ne pojavljuju u zajedničkoj listi; svoju evidenciju vode sami kroz Unos rada

## [1.7.5] — 2026-11-01

### Pregled po ulogama (Početna)
- **Šef sektora (sve šumarije):** kartice po šumarijama (vodeći projektant, broj projektanata, ko kasni, doznaka/stabala/vlake/radni dani) s "Otvori šumariju"; zadnji uneseni dan podijeljen po šumarijama; glavno dugme vodi na izvještaj po šumarijama (`/izvjestaji?tab=sumarije`)
- **Vodeći projektant:** opis tima ("Tvoj tim: PG … · N projektanata"), ukupni učinak naslovljen šumarijom, vodeći projektant označen u karticama
- **Projektant:** "Vidiš samo svoje unose i izvještaje" + oznake dodatnih prava (Operater, Šihter, Izvještaji svih) kao prečice
- "Brzi pristup" → "Ostale stranice": samo na mobitelu i samo stranice koje nisu u donjoj traci
- Pravilna množina (1 projektant, 3 projektanta, 6 projektanata)

## [1.7.4] — 2026-11-01

### Novo
- **Izvještaji → Po šumarijama (Šef sektora):** zbirovi po šumarijama za mjesec ili godinu (projektanti, radni dani, teren, kancelarija, GO, bolovanje, stabala, ha, km), raširivanje po projektantima (vodeći prvi), izvoz u Excel i Word
- **Početna (radnik):** podsjetnik s konkretnim neupisanim radnim danima i vezom na `/unos?datum=…`
- **Početna (admin / vodeći projektant):** "Ukupni učinak" s radnim danima i odsustvima, kao i kod radnika
- **Postavke → Aplikacija:** dugme "Uključi obavijesti" (admin); dozvola se više ne traži automatski pri učitavanju

### Ispravke
- Labele povezane s poljima (Unos učinka, Odjeli) radi čitača ekrana i klika na labelu
- `manifest.json`: tačan opis, orijentacija `any`, zasebne maskable ikone

## [1.7.3] — 2026-10-31

### Sigurnost / zavisnosti
- Next.js 16.3.5 → 16.4.3 (kritične ranjivosti), `eslint-config-next` usklađen
- `xlsx` (high, bez popravka) zamijenjen vlastitim XLSX writerom na `jszip` (`lib/export.ts`)
- `@grpc/grpc-js` ^1.14 preko `overrides`; `npm audit fix` za sharp/source-map-js/re2js
- Preostaju samo moderate nalazi u dev alatu `@capacitor/cli`

### Čišćenje
- Uklonjeni: stari `docs/` build, placeholder `public/app-release.apk`, preusmjerenja `/inzinjeri` i `/plan-projektant`
- `.claude/commands/posalji-apk.md` prilagođen GitHub Release workflowu

## [1.6.0] — 2026-10-30

Nova numeracija: ranije verzije su prešle 9 u zadnjem broju (1.5.154); od ove verzije se strogo prati pravilo gore.

### Uključuje
- **Šumarije:** Šef sektora (vidi sve), Vodeći projektant po šumariji, radnici i pomoćni radnici po šumariji, zasebne postavke izvještaja i zaključavanja
- **Postavke:** kartica Aplikacija (verzija, provjera i ažuriranje, preuzimanje APK-a)
- **Login:** unos PIN-a tipkovnicom i mišem, bez nuđenja spremanja lozinke
- **APK:** automatski build i GitHub Release (`priprema-proizvodnje.apk`)

## [1.0.0] — 2026-09-21

### Dodano
- Inicijalna produkcijska verzija SPA-e
- **Auth:** PIN login (4 cifre), "Zapamti me", role-based pristup (admin/radnik)
- **Šihtarica:** dnevni unosi rada (Doznaka/Vlake), edit/brisanje
- **Izvještaji:** sedmično/mjesečno/godišnje, prikaz po radniku i po odjelu
- **Plan 2026:** upravljanje odjelima (br, GJ, naziv, površina, plan m³, status)
- **Realizacija:** status odjela (Plan / U toku / Završeno), realizacija m³
- **Pregled (admin):** mjesečni pregled svih radnika
- **Profil:** avatar upload (base64, max 2MB), ime i prezime, titula/radno mjesto
- **Admin — Korisnici:** lista radnika s avatarima, dodjela odjela, reset PIN-a
- **Admin — Novi radnik:** forma za dodavanje radnika (defaultni PIN: 1234)
- **PWA:** Service Worker (cache ppbk-v4), offline rad, install prompt
- **Verzioniranje:** `VERSION` konstanta, prikaz na login ekranu i u Postavkama
