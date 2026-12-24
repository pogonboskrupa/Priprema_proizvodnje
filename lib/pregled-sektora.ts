import type { Korisnik } from "@/lib/types";
import type { RedSumarije } from "@/lib/po-sumarijama";
import { jeRadniDan } from "@/lib/praznici";
import { localDateStr } from "@/lib/format";
import { godinaSjece } from "@/lib/plan-sjece";
import { kratkiNaziv } from "@/lib/sumarija";
import { zakljucanoLabel, type ZakljucanoDo } from "@/lib/zakljucavanje";

/** 1 projektant, 2–4 projektanta, 5+ projektanata (11–14 → projektanata) */
export function brojProjektanata(n: number): string {
  const d = n % 10, s = n % 100;
  const rijec = d === 1 && s !== 11 ? "projektant" : d >= 2 && d <= 4 && (s < 12 || s > 14) ? "projektanta" : "projektanata";
  return `${n} ${rijec}`;
}

/** Zadnji radni dan prije zadanog ("YYYY-MM-DD"); preskače vikende i praznike */
export function prethodniRadniDan(datum: string): string {
  const [y, m, d] = datum.split("-").map(Number);
  const x = new Date(y, m - 1, d);
  do x.setDate(x.getDate() - 1);
  while (!jeRadniDan(localDateStr(x)));
  return localDateStr(x);
}

/** Danas, a neradnim danom zadnji radni dan — da vikendom ne piše da niko nije upisao */
export const danProvjere = (danas: string): string => (jeRadniDan(danas) ? danas : prethodniRadniDan(danas));

/** id korisnika → datum zadnjeg upisa */
export type ZadnjiUpisi = Readonly<Record<string, { datum: string } | undefined>>;

export const aktivniProjektanti = (r: RedSumarije): Korisnik[] =>
  r.projektanti.map((p) => p.korisnik).filter((k) => !k.arhiviran);

export const brojUpisalih = (lista: readonly Korisnik[], zadnji: ZadnjiUpisi, dan: string): number =>
  lista.filter((k) => (zadnji[k.id]?.datum ?? "") >= dan).length;

export interface StavkaPaznje {
  kljuc: string;
  naslov: string;
  opis: string;
  hitno: boolean;
  /** Stranica na kojoj se to rješava */
  href?: string;
  /** Šumarija koju treba otvoriti */
  sumarijaId?: string;
}

export interface UlazPaznje {
  redovi: readonly RedSumarije[];
  zadnji: ZadnjiUpisi;
  danas: string;
  /** id korisnika → godišnji plan doznake u ha */
  planHa: Readonly<Record<string, number>>;
  /** po šumarijama iz `redovi` */
  zakljucano: Readonly<Record<string, ZakljucanoDo>>;
  /** "YYYY-MM" prošlog mjeseca; null ako za njega nema evidencije */
  prosliMjesec: string | null;
  opisDatuma: (iso: string) => string;
  /** Nezavršeni odjeli bez projektanta, po planu (godina doznake) i šumariji */
  bezProjektanta: readonly { godina: number; sumarijaId: string; broj: number }[];
}

export function stavkePaznje(u: UlazPaznje): StavkaPaznje[] {
  const granica = prethodniRadniDan(u.danas);
  const sve = u.redovi.length > 1;
  const nazivi = (lista: readonly RedSumarije[]) => lista.map((r) => kratkiNaziv(r.sumarija.naziv)).join(", ");

  const kasne = u.redovi
    .flatMap((r) => aktivniProjektanti(r).map((k) => ({ k, sumarija: r.sumarija, datum: u.zadnji[k.id]?.datum ?? "" })))
    .filter((x) => x.datum < granica)
    .sort((a, b) => a.datum.localeCompare(b.datum))
    .map<StavkaPaznje>(({ k, sumarija, datum }) => ({
      kljuc: `kasni-${k.id}`,
      naslov: k.fullName || k.ime,
      opis: `${datum ? `zadnji upis ${u.opisDatuma(datum)}` : "nema upisa u zadnjih 60 dana"}${sve ? ` · ${kratkiNaziv(sumarija.naziv)}` : ""}`,
      hitno: true,
      sumarijaId: sve ? sumarija.id : undefined,
    }));

  const ostale: StavkaPaznje[] = [];
  const bezVodeceg = u.redovi.filter((r) => !aktivniProjektanti(r).some((k) => k.role === "admin"));
  if (bezVodeceg.length) {
    ostale.push({ kljuc: "vodeci", naslov: "Vodeći projektant nije postavljen", opis: nazivi(bezVodeceg), hitno: false, href: "/postavke" });
  }

  const bezPlana = u.redovi.filter((r) => {
    const tim = aktivniProjektanti(r);
    return tim.length > 0 && !tim.some((k) => (u.planHa[k.id] ?? 0) > 0);
  });
  if (bezPlana.length) {
    ostale.push({
      kljuc: "plan", naslov: `Plan doznake za sječu ${godinaSjece(Number(u.danas.slice(0, 4)))}`,
      opis: `plan po projektantima nije unesen${sve ? ` · ${nazivi(bezPlana)}` : ""}`, hitno: false, href: "/realizacija",
    });
  }

  for (const godina of [...new Set(u.bezProjektanta.map((x) => x.godina))].sort()) {
    const poSumariji = u.redovi.flatMap((r) => {
      const broj = u.bezProjektanta.find((x) => x.godina === godina && x.sumarijaId === r.sumarija.id)?.broj ?? 0;
      return broj ? [{ naziv: kratkiNaziv(r.sumarija.naziv), broj }] : [];
    });
    if (!poSumariji.length) continue;
    ostale.push({
      kljuc: `projektant-${godina}`, naslov: `Odjeli bez projektanta: ${poSumariji.reduce((s, x) => s + x.broj, 0)}`,
      opis: `sječa ${godinaSjece(godina)}${sve ? ` · ${poSumariji.map((x) => `${x.naziv} (${x.broj})`).join(", ")}` : ""}`,
      hitno: false, href: "/odjeli",
    });
  }

  const prosli = u.prosliMjesec;
  const otvorene = prosli ? u.redovi.filter((r) => (u.zakljucano[r.sumarija.id] ?? "") < prosli) : [];
  if (prosli && otvorene.length) {
    ostale.push({
      kljuc: "zakljucavanje", naslov: `Zaključavanje: ${zakljucanoLabel(prosli)}`,
      opis: `mjesec je još otvoren${sve ? ` · ${nazivi(otvorene)}` : ""}`, hitno: false, href: "/postavke",
    });
  }

  return [...kasne, ...ostale];
}
