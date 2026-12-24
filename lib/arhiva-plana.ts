import type { Odjel, OdjelGodina, Ostvareno } from "@/lib/types";
import { EVIDENCIJA_OD } from "@/lib/godine";
import { jeUPlanu, odjelZaGodinu, projektantOdjela, type StanjeOdjela } from "@/lib/plan-sjece";

export interface RadUOdjelu {
  odjelId: string;
  datum: string;
  vrsta: string;
  hektari?: number | null;
  brojStabala?: number | null;
  kilometri?: number | null;
}

/**
 * Godina plana kojoj pripada rad u odjelu. U pravilu godina unosa; ali doznaka završena u januaru
 * pripada prošlom planu dok odjel nije u novom, a kod prenesenog odjela i sve do dana prenosa
 * (toliko je već oduzeto od ostatka).
 */
export function planUnosa(o: Odjel, datum: string): number | null {
  const dan = datum.slice(0, 10);
  const godina = Number(dan.slice(0, 4));
  const preneseno = o.poGodini?.[String(godina)]?.prenesenoDana;
  if (jeUPlanu(o, godina) && !(preneseno && dan <= preneseno)) return godina;
  return jeUPlanu(o, godina - 1) ? godina - 1 : null;
}

export const kljucOstvarenog = (odjelId: string, godina: number) => `${odjelId}|${godina}`;

export function ostvarenoPoPlanu(odjeli: readonly Odjel[], unosi: readonly RadUOdjelu[]): Map<string, Ostvareno> {
  const poId = new Map(odjeli.map((o) => [o.id, o]));
  const zbir = new Map<string, Ostvareno>();
  for (const u of unosi) {
    if (u.vrsta !== "DOZNAKA" && u.vrsta !== "VLAKA") continue;
    const o = poId.get(u.odjelId);
    const godina = o ? planUnosa(o, u.datum) : null;
    if (godina === null) continue;
    const k = kljucOstvarenog(u.odjelId, godina);
    const z = zbir.get(k) ?? { ha: 0, stabala: 0, km: 0 };
    if (u.vrsta === "DOZNAKA") { z.ha += Number(u.hektari) || 0; z.stabala += Number(u.brojStabala) || 0; }
    else z.km += Number(u.kilometri) || 0;
    zbir.set(k, z);
  }
  return zbir;
}

export interface NapredakPlana {
  /** Godina doznake; null = rad nije pripao nijednom planu, pa se gleda cijeli odjel i samo ta godina */
  plan: number | null;
  povrsina: number;
  ha: number;
}

/**
 * Koliko je plana odjela doznačeno do kraja perioda. Gleda se plan kojem pripada rad u periodu, a ne zbir
 * svih godina: odjel koji se vrati u plan nakon više godina ponovo kreće od nule.
 */
export function napredakPlana(o: Odjel, uPeriodu: readonly RadUOdjelu[], doKraja: readonly RadUOdjelu[]): NapredakPlana {
  const planovi = uPeriodu.map((u) => planUnosa(o, u.datum)).filter((g) => g !== null);
  const plan = planovi.length ? Math.max(...planovi) : null;
  const godina = uPeriodu.at(-1)?.datum.slice(0, 4) ?? "";
  const ha = doKraja
    .filter((u) => u.vrsta === "DOZNAKA" && (plan !== null ? planUnosa(o, u.datum) === plan : u.datum.startsWith(godina)))
    .reduce((s, u) => s + (Number(u.hektari) || 0), 0);
  return { plan, povrsina: plan !== null ? odjelZaGodinu(o, plan).povrsina : Number(o.povrsina) || 0, ha };
}

const NISTA: Ostvareno = { ha: 0, stabala: 0, km: 0 };

export interface RedArhive {
  odjel: Odjel;
  stanje: StanjeOdjela;
  ostvareno: Ostvareno;
  projektantId: string | null;
  prenesenoIz?: number;
  /** Ostatak je u planu naredne godine */
  prenesenoDalje: boolean;
}

export function redoviPlana(
  odjeli: readonly Odjel[], godina: number, ostvareno: ReadonlyMap<string, Ostvareno>,
  stara: ReadonlyMap<string, string>, jeZakljucan: (o: Odjel) => boolean,
): RedArhive[] {
  return odjeli.filter((o) => jeUPlanu(o, godina)).map((o) => {
    const g = o.poGodini?.[String(godina)];
    const naredna = o.poGodini?.[String(godina + 1)];
    return {
      odjel: o,
      stanje: odjelZaGodinu(o, godina),
      // zaključan plan čita brojke zapisane pri zaključavanju, pa ga kasnije izmjene unosa ne mijenjaju
      ostvareno: (jeZakljucan(o) && g?.ostvareno) || ostvareno.get(kljucOstvarenog(o.id, godina)) || NISTA,
      projektantId: projektantOdjela(o, godina, stara),
      prenesenoIz: g?.prenesenoIz,
      prenesenoDalje: !!naredna?.uPlanu && naredna.prenesenoIz === godina,
    };
  });
}

export const jeZavrsen = (r: RedArhive) => r.stanje.doznaceno && r.stanje.vlakeProjektovane;

export interface ZbirPlana {
  odjela: number; zavrseno: number; preneseno: number;
  planHa: number; ha: number; stabala: number; km: number;
  planM3: number; realM3: number;
}

export function zbirPlana(redovi: readonly RedArhive[]): ZbirPlana {
  const suma = (f: (r: RedArhive) => number) => redovi.reduce((s, r) => s + f(r), 0);
  return {
    odjela: redovi.length,
    zavrseno: redovi.filter(jeZavrsen).length,
    preneseno: redovi.filter((r) => r.prenesenoDalje).length,
    planHa: suma((r) => r.stanje.povrsina),
    ha: suma((r) => r.ostvareno.ha),
    stabala: suma((r) => r.ostvareno.stabala),
    km: suma((r) => r.ostvareno.km),
    planM3: suma((r) => r.stanje.plan_cet + r.stanje.plan_lis),
    realM3: suma((r) => r.stanje.real_cet + r.stanje.real_lis),
  };
}

/**
 * Šta se upisuje u odjel pri zaključavanju: cijelo stanje te godine, izričito. Poslije toga arhiva ne
 * zavisi od površine odjela, starih polja bez godine ni od izmjena unosa. null = odjel se ne dira.
 */
export function snimakZaArhivu(
  o: Odjel, godina: number, ostvareno: ReadonlyMap<string, Ostvareno>, stara: ReadonlyMap<string, string>,
): OdjelGodina | null {
  if (jeUPlanu(o, godina)) {
    return {
      ...odjelZaGodinu(o, godina),
      uPlanu: true,
      projektantId: projektantOdjela(o, godina, stara),
      ostvareno: ostvareno.get(kljucOstvarenog(o.id, godina)) ?? NISTA,
    };
  }
  // u prvoj godini članstvo se podrazumijeva, pa bi arhiviran odjel poslije vraćanja ušao u zaključan plan
  return godina === EVIDENCIJA_OD && o.poGodini?.[String(godina)]?.uPlanu === undefined ? { uPlanu: false } : null;
}
