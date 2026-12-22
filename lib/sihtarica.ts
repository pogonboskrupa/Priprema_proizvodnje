import type { UnosRada, VrstaRada } from "@/lib/types";
import { localDateStr } from "@/lib/format";
import { praznik } from "@/lib/praznici";
import { VRSTA, ODSUSTVA as ODSUSTVO } from "@/lib/vrste";


export const DANI_KRATKO = ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"] as const;

export interface DanSihtarice {
  datum: string; // "YYYY-MM-DD"
  dan: number;
  weekday: number; // 0 = nedjelja
  vikend: boolean;
  praznik: string | null;
  /** Vikend ili praznik */
  neradni: boolean;
  /** Praznik na radni dan (pon–pet): nije radni dan, ali je plaćen (bez toplog obroka) i ulazi u zbir dana */
  placenPraznik: boolean;
  /** Nedjeljom se ne upisuje (isto pravilo kao Unos rada) */
  zakljucan: boolean;
  /** Godišnji/bolovanje zajedno s drugom aktivnošću istog dana */
  konflikt: boolean;
  buduci: boolean;
  danas: boolean;
  unosi: UnosRada[];
}

export function daniMjeseca(year: number, month: number, unosi: readonly UnosRada[]): DanSihtarice[] {
  const poDanu = new Map<string, UnosRada[]>();
  for (const u of unosi) {
    const k = u.datum.slice(0, 10);
    const list = poDanu.get(k);
    if (list) list.push(u);
    else poDanu.set(k, [u]);
  }
  const danas = localDateStr();
  const brojDana = new Date(year, month, 0).getDate();
  return Array.from({ length: brojDana }, (_, i) => {
    const d = new Date(year, month - 1, i + 1);
    const datum = localDateStr(d);
    const weekday = d.getDay();
    const vikend = weekday === 0 || weekday === 6;
    const p = praznik(datum);
    const dnevni = poDanu.get(datum) ?? [];
    return {
      datum,
      dan: i + 1,
      weekday,
      vikend,
      praznik: p,
      neradni: vikend || !!p,
      placenPraznik: !!p && !vikend,
      zakljucan: weekday === 0,
      konflikt: jeKonflikt(dnevni),
      buduci: datum > danas,
      danas: datum === danas,
      unosi: dnevni,
    };
  });
}

/** Unaprijed (poslije danas, samo do kraja tekućeg mjeseca) upisuju se samo ova odsustva */
export const VRSTE_UNAPRIJED: ReadonlySet<VrstaRada> = new Set<VrstaRada>(["GODISNJI", "BOLOVANJE", "PRAZNIK"]);

/** Zadnji dan tekućeg mjeseca, "YYYY-MM-DD" */
export function krajTekucegMjeseca(danas = localDateStr()): string {
  const [y, m] = danas.split("-").map(Number);
  return localDateStr(new Date(y, m, 0));
}

/** Budući dan u tekućem mjesecu — smije se upisati godišnji ili bolovanje */
export function jeUnaprijedDozvoljen(datum: string, danas = localDateStr()): boolean {
  const d = datum.slice(0, 10);
  return d > danas && d <= krajTekucegMjeseca(danas);
}

export function jeKonflikt(unosi: readonly { vrsta: VrstaRada }[]): boolean {
  const vrste = new Set(unosi.map((u) => u.vrsta));
  const odsustva = [...vrste].filter((v) => ODSUSTVO.has(v)).length;
  return odsustva > 0 && vrste.size > 1;
}

/**
 * Pravila upisa zajednička za Šihtaricu, Unos rada i Unos učinka.
 * null = dozvoljeno; inače poruka zašto nije.
 */
export function zabranaUpisa(datum: string, postojeci: readonly { vrsta: VrstaRada }[], vrsta: VrstaRada): string | null {
  const label = VRSTA[vrsta].label;
  const danas = localDateStr();
  if (datum.slice(0, 10) > danas) {
    if (!jeUnaprijedDozvoljen(datum, danas)) return "Unaprijed se upisuje samo do kraja tekućeg mjeseca.";
    if (!VRSTE_UNAPRIJED.has(vrsta)) return "Unaprijed se mogu upisati samo godišnji odmor, bolovanje i praznik.";
  }
  // doznaka/vlaka mogu biti u više odjela istog dana
  const visestruko = vrsta === "DOZNAKA" || vrsta === "VLAKA";
  if (!visestruko && postojeci.some((u) => u.vrsta === vrsta)) return `${label} je već upisan za ovaj dan.`;
  // Jedan unos po danu: prisustvo (teren, kancelarija, godišnji, bolovanje) isključuje sve drugo;
  // doznaka/vlaka mogu biti višestruki ali ne miješaju se s prisustvima.
  if (postojeci.length > 0) {
    const imaPrisustvo = postojeci.some((u) => u.vrsta !== "DOZNAKA" && u.vrsta !== "VLAKA");
    if (imaPrisustvo) return "Za ovaj dan je već upisan unos — jedan dan, jedan tip aktivnosti.";
    if (!visestruko) return "Za ovaj dan su već upisane doznaka ili vlaka.";
  }
  if (jeKonflikt([...postojeci, { vrsta }])) {
    return ODSUSTVO.has(vrsta)
      ? `${label} je za cijeli dan — ovaj dan već ima drugu aktivnost.`
      : "Za ovaj dan je upisano odsustvo (godišnji, bolovanje, čl. 76 ili plaćeno odsustvo).";
  }
  return null;
}

/**
 * Ista pravila za izmjenu postojećeg unosa. Provjera ide samo kad se mijenja vrsta,
 * pa se količina na ranije upisanom (konfliktnom) danu i dalje može ispraviti.
 */
export function zabranaIzmjene(
  u: Pick<UnosRada, "id" | "datum" | "vrsta" | "inzinjerId">,
  novaVrsta: VrstaRada,
  sviUnosi: readonly Pick<UnosRada, "id" | "datum" | "vrsta" | "inzinjerId">[],
): string | null {
  if (novaVrsta === u.vrsta) return null;
  const dan = u.datum.slice(0, 10);
  const ostali = sviUnosi.filter((x) => x.id !== u.id && x.inzinjerId === u.inzinjerId && x.datum.slice(0, 10) === dan);
  return zabranaUpisa(dan, ostali, novaVrsta);
}

export interface SihtaricaRezime {
  /** Zbir dana mjeseca (do danas): radni dani + plaćeni praznici na radni dan */
  radnihDana: number;
  /** Dani praznika (državni na radni dan ili upisani kao "Praznik"); plaćeni su, bez toplog obroka */
  praznikDana: number;
  popunjeno: number;
  ha: number;
  stabala: number;
  km: number;
  konflikti: number;
  /** Broj dana u kojima se vrsta pojavljuje (ne broj unosa) */
  daniPoVrsti: Record<VrstaRada, number>;
}

export function rezime(dani: readonly DanSihtarice[]): SihtaricaRezime {
  const r: SihtaricaRezime = {
    radnihDana: 0, praznikDana: 0, popunjeno: 0, ha: 0, stabala: 0, km: 0, konflikti: 0,
    daniPoVrsti: { DOZNAKA: 0, VLAKA: 0, TEREN: 0, KANCELARIJA: 0, GODISNJI: 0, BOLOVANJE: 0, CLAN76: 0, PLACENO: 0, PRAZNIK: 0 },
  };
  for (const d of dani) {
    // plaćeni praznik se računa kao popunjen dan i ulazi u zbir (21 umjesto 20 u novembru 2026.)
    if ((!d.neradni || d.placenPraznik) && !d.buduci) {
      r.radnihDana++;
      if (d.unosi.length || d.placenPraznik) r.popunjeno++;
    }
    if ((d.placenPraznik && !d.buduci) || d.unosi.some((u) => u.vrsta === "PRAZNIK")) r.praznikDana++;
    if (d.konflikt) r.konflikti++;
    for (const v of new Set(d.unosi.map((u) => u.vrsta))) r.daniPoVrsti[v]++;
    for (const u of d.unosi) {
      r.ha += Number(u.hektari) || 0;
      r.stabala += Number(u.brojStabala) || 0;
      r.km += Number(u.kilometri) || 0;
    }
  }
  return r;
}

export function datumiZaPopunu(
  dani: readonly DanSihtarice[],
  od: string,
  do_: string,
  opts: { preskociNeradne: boolean; samoPrazne: boolean; vrsta: VrstaRada },
): string[] {
  return dani
    .filter((d) => d.datum >= od && d.datum <= do_ && !d.zakljucan)
    .filter((d) => !(opts.preskociNeradne && d.neradni))
    .filter((d) => !(opts.samoPrazne && d.unosi.length > 0))
    .filter((d) => !zabranaUpisa(d.datum, d.unosi, opts.vrsta))
    .map((d) => d.datum);
}

/** Najbliži raniji dan u mjesecu koji ima unose (za "Kao prethodni dan") */
export function prethodniPopunjen(dani: readonly DanSihtarice[], datum: string): DanSihtarice | null {
  for (let i = dani.length - 1; i >= 0; i--) {
    if (dani[i].datum < datum && dani[i].unosi.length) return dani[i];
  }
  return null;
}

/** Ko je unio podatak, ako to nije sam radnik (admin/operater preko Unosa učinka ili Unosa rada) */
export function unioDrugi(u: UnosRada): { ime: string; puno: string } | null {
  if (!u.createdById || u.createdById === u.inzinjerId) return null;
  const k = u.creator;
  if (k) return { ime: k.ime, puno: k.fullName || k.ime };
  const uloga = u.createdByRole === "admin" ? "admin" : "operater";
  return { ime: uloga, puno: uloga };
}

// de-DE daje isti zapis kao bosanski (1.234,5), a za razliku od bs-BA postoji u svakom pregledniku
export const fmtBroj = (n: number, dec = 2) => n.toLocaleString("de-DE", { maximumFractionDigits: dec });

/** "1,5 ha · 120 st." / "0,8 km" / "" */
export function ucinakLabel(u: UnosRada): string {
  const parts: string[] = [];
  if (u.hektari) parts.push(`${fmtBroj(u.hektari)} ha`);
  if (u.brojStabala) parts.push(`${fmtBroj(u.brojStabala, 0)} st.`);
  if (u.kilometri) parts.push(`${fmtBroj(u.kilometri)} km`);
  return parts.join(" · ");
}
