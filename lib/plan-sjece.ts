import type { Korisnik, Odjel, OdjelGodina } from "@/lib/types";
import { EVIDENCIJA_OD } from "@/lib/godine";

// Plan se vodi po godini doznake (ključ u bazi); siječe se godinu kasnije.
export const godinaSjece = (doznaka: number): number => doznaka + 1;

/** "sječa 2028 · doznaka 2027" */
export const opisPlana = (doznaka: number): string => `sječa ${godinaSjece(doznaka)} · doznaka ${doznaka}`;

export interface StanjeOdjela {
  /** Površina u ovom planu */
  povrsina: number;
  plan_cet: number;
  plan_lis: number;
  real_cet: number;
  real_lis: number;
  doznaceno: boolean;
  vlakeProjektovane: boolean;
}

/**
 * Plan, realizacija i status odjela za godinu doznake. Polja upisana prije uvođenja godina
 * (ravno na odjelu) pripadaju prvoj godini evidencije. Provjerava se svako polje zasebno:
 * upis statusa za 2026 ne smije sakriti stari plan u m³.
 */
export function odjelZaGodinu(o: Odjel, year: number): StanjeOdjela {
  const g: OdjelGodina = o.poGodini?.[String(year)] ?? {};
  const staro: Partial<Odjel> = year === EVIDENCIJA_OD ? o : {};
  const broj = (k: "plan_cet" | "plan_lis" | "real_cet" | "real_lis") => Number(g[k] ?? staro[k]) || 0;
  return {
    povrsina: Number(g.povrsina ?? o.povrsina) || 0,
    plan_cet: broj("plan_cet"),
    plan_lis: broj("plan_lis"),
    real_cet: broj("real_cet"),
    real_lis: broj("real_lis"),
    doznaceno: !!(g.doznaceno ?? staro.doznaceno),
    vlakeProjektovane: !!(g.vlakeProjektovane ?? staro.vlakeProjektovane),
  };
}

export function imaPodatke(g: Pick<StanjeOdjela, "plan_cet" | "plan_lis" | "real_cet" | "real_lis">): boolean {
  return g.plan_cet > 0 || g.plan_lis > 0 || g.real_cet > 0 || g.real_lis > 0;
}

/**
 * Da li je odjel u planu za godinu doznake. Prije uvođenja članstva svi odjeli su bili u planu 2026,
 * a u kasnijim godinama samo oni kojima je već upisan plan.
 */
export function jeUPlanu(o: Odjel, year: number, tekuca = new Date().getFullYear()): boolean {
  const izricito = o.poGodini?.[String(year)]?.uPlanu;
  const saPodacima = imaPodatke(odjelZaGodinu(o, year));
  // arhiviran odjel ostaje u prošlim godinama, a iz tekuće i naredne nestaje ako nema brojki
  if (o.arhiviran && year >= tekuca) return saPodacima && izricito !== false;
  return izricito ?? (saPodacima || (year === EVIDENCIJA_OD && !o.arhiviran));
}

/** Godina plana na kojoj se odjel sada vodi: tekuća, ili zadnja ranija ako u tekućoj nije u planu */
export function godinaPlanaOdjela(o: Odjel, do_ = new Date().getFullYear()): number | null {
  for (let g = do_; g >= EVIDENCIJA_OD; g--) if (jeUPlanu(o, g)) return g;
  return null;
}

/** Koliko godina unaprijed se može planirati (trajanje šumskogospodarske osnove) */
export const PLAN_UNAPRIJED = 10;

/** Godine doznake u kojima odjel ima plan, od najranije */
export function planoviOdjela(o: Odjel, tekuca = new Date().getFullYear()): number[] {
  const godine = new Set([EVIDENCIJA_OD, ...Object.keys(o.poGodini ?? {}).map(Number)]);
  return [...godine].filter((g) => jeUPlanu(o, g, tekuca)).sort((a, b) => a - b);
}

/** Sve godine za pregled: od prve evidencije do naredne, i svaka kasnija koja već ima plan; najnovija prva */
export function godinePlanova(odjeli: readonly Odjel[], tekuca = new Date().getFullYear()): number[] {
  const godine = new Set(odjeli.flatMap((o) => planoviOdjela(o, tekuca)));
  for (let g = EVIDENCIJA_OD; g <= tekuca + 1; g++) godine.add(g);
  return [...godine].sort((a, b) => b - a);
}

/** Stara rješenja (bez godine) stoje na korisniku i važe za prvu godinu: odjelId → korisnikId */
export function staraRjesenja(korisnici: readonly Pick<Korisnik, "id" | "odjeliRjesenjaIds">[]): Map<string, string> {
  return new Map(korisnici.flatMap((k) => (k.odjeliRjesenjaIds ?? []).map((id) => [id, k.id] as const)));
}

/** null = izričito bez projektanta; poništava i staro rješenje */
export function projektantOdjela(o: Odjel, year: number, stara: ReadonlyMap<string, string>): string | null {
  const g = o.poGodini?.[String(year)]?.projektantId;
  if (g !== undefined) return g;
  return year === EVIDENCIJA_OD ? stara.get(o.id) ?? null : null;
}

/** Kopija odjela s izmjenom samo jedne godine (prikaz prije potvrde servera) */
export function izmijeniGodinu(o: Odjel, year: number, izmjena: OdjelGodina): Odjel {
  const k = String(year);
  return { ...o, poGodini: { ...o.poGodini, [k]: { ...o.poGodini?.[k], ...izmjena } } };
}

/** Upis u plan jedne godine: postojeći odjel ili novi */
export type StavkaPlana =
  | { id: string; polja: OdjelGodina }
  | { novi: { gj: string; broj: string; povrsina: number }; polja: OdjelGodina };

/** Odjel iz prošlogodišnjeg plana kojem doznaka ili vlake nisu završene, a u ovom planu ga još nema */
export function jeZaPrenos(o: Odjel, godina: number, tekuca = new Date().getFullYear()): boolean {
  const prosla = godina - 1;
  // u planu koji još nije počeo ništa nije "nezavršeno"
  if (prosla > tekuca || prosla < EVIDENCIJA_OD || o.arhiviran || !jeUPlanu(o, prosla) || jeUPlanu(o, godina)) return false;
  const s = odjelZaGodinu(o, prosla);
  return !(s.doznaceno && s.vlakeProjektovane);
}

const zaokruzi = (n: number) => Math.max(0, Math.round(n * 100) / 100);

/** Šta je ostalo od prošle godine; završena doznaka ne nosi ni ha ni m³ */
export function ostatakPlana(s: StanjeOdjela, doznacenoHa: number): { ha: number; cet: number; lis: number } {
  if (s.doznaceno) return { ha: 0, cet: 0, lis: 0 };
  return { ha: zaokruzi(s.povrsina - doznacenoHa), cet: zaokruzi(s.plan_cet - s.real_cet), lis: zaokruzi(s.plan_lis - s.real_lis) };
}

/** Nezavršeni odjeli bez projektanta u tekućem i narednom planu */
export function odjeliBezProjektanta(
  odjeli: readonly Odjel[], stara: ReadonlyMap<string, string>, tekuca: number,
): { godina: number; odjel: Odjel }[] {
  return [tekuca, tekuca + 1].flatMap((godina) => odjeli
    .filter((o) => {
      if (o.arhiviran || !jeUPlanu(o, godina, tekuca) || projektantOdjela(o, godina, stara)) return false;
      const s = odjelZaGodinu(o, godina);
      return !(s.doznaceno && s.vlakeProjektovane);
    })
    .map((odjel) => ({ godina, odjel })));
}
