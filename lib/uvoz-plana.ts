import type { Korisnik, Odjel, OdjelGodina } from "@/lib/types";
import { parseDecimal, parseM3 } from "@/lib/format";
import { jeUPlanu, odjelZaGodinu, type StavkaPlana } from "@/lib/plan-sjece";

/** Lista odjela zalijepljena iz Excela (ćelije odvojene tabom). Redoslijed kad nema zaglavlja. */
const KOLONE = ["gj", "broj", "ha", "cet", "lis", "projektant"] as const;
type Kolona = (typeof KOLONE)[number];
export type RedUvoza = Record<Kolona, string>;

const bezKvacica = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();

const ZAGLAVLJE: readonly [RegExp, Kolona][] = [
  [/^gj$|gospodarsk/, "gj"],
  [/projektant/, "projektant"],
  [/cetinar/, "cet"],
  [/liscar/, "lis"],
  [/povrsin|hektar|^ha$|\(ha\)/, "ha"],
  [/odjel|^br/, "broj"],
];
const kolonaZaglavlja = (celija: string): Kolona | null => ZAGLAVLJE.find(([re]) => re.test(bezKvacica(celija)))?.[1] ?? null;

export function procitajTabelu(tekst: string): RedUvoza[] {
  const linije = tekst.split(/\r?\n/).filter((l) => l.trim());
  const razdvoji = (l: string) => l.split(l.includes("\t") ? "\t" : ";").map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
  let raspored: (Kolona | null)[] = [...KOLONE];
  const redovi: RedUvoza[] = [];
  let zadnjaGj = "";

  for (const celije of linije.map(razdvoji)) {
    const naslovi = celije.map(kolonaZaglavlja);
    if (naslovi.includes("broj") && naslovi.filter(Boolean).length >= 2) { raspored = naslovi; continue; }
    if (celije.some((c) => /^(ukupno|suma|svega)\b/.test(bezKvacica(c)))) continue;

    const red: RedUvoza = { gj: "", broj: "", ha: "", cet: "", lis: "", projektant: "" };
    raspored.forEach((k, i) => { if (k && celije[i]) red[k] = celije[i]; });
    // "Vojskova / 46" u jednoj koloni
    const spojeno = !red.gj && /^(.*\p{L}.*?)\s*\/\s*(\S+)$/u.exec(red.broj);
    if (spojeno) [, red.gj, red.broj] = spojeno;
    // spojene ćelije: GJ piše samo u prvom redu
    red.gj ||= zadnjaGj;
    zadnjaGj = red.gj;
    if (Object.entries(red).some(([k, v]) => k !== "gj" && v)) redovi.push(red);
  }
  return redovi;
}

export const redUTekst = (r: RedUvoza): string => KOLONE.map((k) => r[k]).join("\t");

/** Ime iz tabele → korisnik; redoslijed imena i prezimena i kvačice nisu bitni */
export function nadjiProjektanta(ime: string, projektanti: readonly Korisnik[]): Korisnik | null {
  const kljuc = (s: string) => bezKvacica(s).split(/[\s,.]+/).filter(Boolean).sort().join(" ");
  const k = kljuc(ime);
  const nadjeni = k ? projektanti.filter((p) => kljuc(p.fullName || "") === k || kljuc(p.ime) === k) : [];
  return nadjeni.length === 1 ? nadjeni[0] : null;
}

export type StatusReda = "novi" | "dodaj" | "azuriraj" | "greska";

export interface PregledReda {
  red: RedUvoza;
  status: StatusReda;
  greska?: string;
  /** Red se snima, ali nešto nije preuzeto */
  upozorenje?: string;
  ha: number | null;
  /** Površina odjela u bazi, kad se razlikuje od one u listi */
  haPrije?: number;
  projektant: Korisnik | null;
  stavka?: StavkaPlana;
}

export const kljucOdjela = (gj: string, broj: string) => `${gj.trim().toUpperCase()}|${broj.trim().toUpperCase()}`;

export function provjeriUvoz(
  redovi: readonly RedUvoza[], odjeli: readonly Odjel[], projektanti: readonly Korisnik[], godina: number,
): PregledReda[] {
  const postojeci = new Map(odjeli.map((o) => [kljucOdjela(o.gj, o.broj), o]));
  const vidjeni = new Set<string>();

  return redovi.map((red) => {
    const ha = parseDecimal(red.ha), cet = parseM3(red.cet), lis = parseM3(red.lis);
    const projektant = nadjiProjektanta(red.projektant, projektanti);
    const greska = (tekst: string): PregledReda => ({ red, status: "greska", greska: tekst, ha, projektant });
    if (!red.broj) return greska("fali broj odjela");
    if (!red.gj) return greska("fali gospodarska jedinica");
    if (Number.isNaN(ha)) return greska(`površina „${red.ha}“ nije broj`);
    if (Number.isNaN(cet)) return greska(`četinari „${red.cet}“ nije broj`);
    if (Number.isNaN(lis)) return greska(`lišćari „${red.lis}“ nije broj`);
    const kljuc = kljucOdjela(red.gj, red.broj);
    if (vidjeni.has(kljuc)) return greska("odjel je dva puta u listi");
    vidjeni.add(kljuc);

    const o = postojeci.get(kljuc);
    if (o?.arhiviran) return greska("odjel je u arhivi — prvo ga vrati iz arhive");
    if (!o && !ha) return greska("za novi odjel treba površina");

    const polja: OdjelGodina = {
      uPlanu: true,
      ...(cet !== null && { plan_cet: cet }),
      ...(lis !== null && { plan_lis: lis }),
      ...(projektant && { projektantId: projektant.id }),
    };
    const upozorenje = red.projektant && !projektant ? `projektant „${red.projektant}“ nije prepoznat` : undefined;
    if (!o) {
      const novi = { gj: red.gj.trim(), broj: red.broj.trim(), povrsina: ha as number };
      return { red, status: "novi", ha, projektant, upozorenje, stavka: { novi, polja } };
    }
    const haPrije = odjelZaGodinu(o, godina).povrsina;
    const druga = ha !== null && ha !== haPrije;
    // drugačija površina vrijedi samo za ovaj plan, da ranije godine ostanu iste
    if (druga) polja.povrsina = ha;
    return {
      red, status: jeUPlanu(o, godina) ? "azuriraj" : "dodaj", ha: ha ?? haPrije, projektant, upozorenje,
      ...(druga && { haPrije }), stavka: { id: o.id, polja },
    };
  });
}
