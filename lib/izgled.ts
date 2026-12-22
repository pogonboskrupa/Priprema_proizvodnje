// Izgled aplikacije (gornja i donja traka, dugmad) po profilima. Postavlja ga Šef sektora u Postavke → Editor.
// Profil s najužim opsegom pobjeđuje: korisnik → posebno pravo → uloga → svi.

export type Oblik = "ostro" | "blago" | "zaobljeno" | "pilula";
export type StilDugmeta = "puno" | "obrub" | "blago";

export interface Traka {
  pozadina: string;
  tekst: string;
  /** Boja aktivne stavke (podloga u gornjoj, tekst i oznaka u donjoj traci) */
  aktivno: string;
  /** Neprozirnost podloge u %, 0–100 */
  providnost: number;
}

export interface Dugmad {
  pozadina: string;
  tekst: string;
  providnost: number;
  oblik: Oblik;
  stil: StilDugmeta;
  /** Boja dugmeta ＋ Upiši i "Sačuvaj" u brzom unosu */
  upis: string;
}

export interface Tema {
  gornja: Traka;
  donja: Traka;
  dugmad: Dugmad;
}

/** Ključ profila → tema; "sve" vrijedi za sve korisnike koji nemaju užu temu */
export type Teme = Record<string, Tema>;

/** Odgovara izgledu bez teme, da prvo snimanje ne promijeni ništa dok se ne mijenjaju vrijednosti */
export const ZADANA_TEMA: Tema = {
  gornja: { pozadina: "#14432a", tekst: "#ffffff", aktivno: "#ffffff", providnost: 100 },
  donja: { pozadina: "#ffffff", tekst: "#64716a", aktivno: "#14432a", providnost: 95 },
  dugmad: { pozadina: "#1f5c3c", tekst: "#ffffff", providnost: 100, oblik: "blago", stil: "puno", upis: "#c94a17" },
};

export const OBLICI: readonly { id: Oblik; naziv: string; radijus: string }[] = [
  { id: "ostro", naziv: "Oštri uglovi", radijus: "0px" },
  { id: "blago", naziv: "Blago zaobljeno", radijus: "8px" },
  { id: "zaobljeno", naziv: "Zaobljeno", radijus: "14px" },
  { id: "pilula", naziv: "Pilula", radijus: "9999px" },
];

export const STILOVI: readonly { id: StilDugmeta; naziv: string }[] = [
  { id: "puno", naziv: "Puna boja" },
  { id: "obrub", naziv: "Samo obrub" },
  { id: "blago", naziv: "Blaga podloga" },
];

export const PROFILI: readonly { kljuc: string; naziv: string }[] = [
  { kljuc: "sve", naziv: "Svi korisnici (zadano)" },
  { kljuc: "uloga_sef", naziv: "Šef sektora" },
  { kljuc: "uloga_vodeci", naziv: "Vodeći projektanti" },
  { kljuc: "uloga_projektant", naziv: "Projektanti" },
  { kljuc: "pravo_operater", naziv: "Operateri" },
  { kljuc: "pravo_sihter", naziv: "Šihteri" },
];

export const kljucKorisnika = (id: string) => `korisnik_${id}`;

export interface ProfilKorisnika {
  id: string;
  role?: unknown;
  sumarijaId?: unknown;
  operater?: boolean;
  sihter?: boolean;
}

/** Ključevi od najužeg prema najširem — prvi koji ima temu se primjenjuje */
export function kljuceviProfila(k: ProfilKorisnika): string[] {
  const uloga = k.role === "admin" ? (k.sumarijaId ? "uloga_vodeci" : "uloga_sef") : "uloga_projektant";
  return [
    kljucKorisnika(k.id),
    ...(k.sihter ? ["pravo_sihter"] : []),
    ...(k.operater ? ["pravo_operater"] : []),
    uloga,
    "sve",
  ];
}

/** Tema za korisnika i ključ profila iz kojeg dolazi; null = nigdje nema teme, ostaje izgled aplikacije */
export function razrijesiTemu(teme: Teme, k: ProfilKorisnika): { tema: Tema; izvor: string } | null {
  const izvor = kljuceviProfila(k).find((kl) => teme[kl]);
  return izvor ? { tema: teme[izvor], izvor } : null;
}

// Vrijednosti dolaze iz baze i idu u CSS — dozvoljen je samo #rrggbb, sve ostalo pada na zadano
const HEX = /^#[0-9a-f]{6}$/i;
const boja = (v: unknown, zadano: string) => (typeof v === "string" && HEX.test(v) ? v.toLowerCase() : zadano);
const posto = (v: unknown, zadano: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : zadano);
const izbor = <T extends string>(v: unknown, dozvoljeno: readonly { id: T }[], zadano: T): T =>
  dozvoljeno.some((d) => d.id === v) ? (v as T) : zadano;

function traka(raw: unknown, z: Traka): Traka {
  const r = (raw ?? {}) as Record<string, unknown>;
  return { pozadina: boja(r.pozadina, z.pozadina), tekst: boja(r.tekst, z.tekst), aktivno: boja(r.aktivno, z.aktivno), providnost: posto(r.providnost, z.providnost) };
}

export function ocistiTemu(raw: unknown): Tema {
  const r = (raw ?? {}) as Record<string, unknown>;
  const d = (r.dugmad ?? {}) as Record<string, unknown>;
  const z = ZADANA_TEMA.dugmad;
  return {
    gornja: traka(r.gornja, ZADANA_TEMA.gornja),
    donja: traka(r.donja, ZADANA_TEMA.donja),
    dugmad: {
      pozadina: boja(d.pozadina, z.pozadina),
      tekst: boja(d.tekst, z.tekst),
      providnost: posto(d.providnost, z.providnost),
      oblik: izbor(d.oblik, OBLICI, z.oblik),
      stil: izbor(d.stil, STILOVI, z.stil),
      upis: boja(d.upis, z.upis),
    },
  };
}

export function ocistiTeme(raw: unknown): Teme {
  const r = (raw ?? {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v && typeof v === "object").map(([k, v]) => [k, ocistiTemu(v)]));
}

const mix = (c: string, p: number) => `color-mix(in srgb, ${c} ${p}%, transparent)`;

/** CSS varijable teme; stil dugmeta je razriješen ovdje da se može primijeniti i na pregled u editoru */
export function cssVarijable(t: Tema): Record<string, string> {
  const d = t.dugmad;
  const dugme = {
    puno: { fill: mix(d.pozadina, d.providnost), boja: d.tekst, ring: "none" },
    obrub: { fill: "transparent", boja: d.pozadina, ring: `inset 0 0 0 1.5px ${d.pozadina}` },
    blago: { fill: mix(d.pozadina, Math.round(d.providnost * 0.16)), boja: d.pozadina, ring: "none" },
  }[d.stil];
  return {
    "--t-u": d.upis,
    "--t-g-bg": mix(t.gornja.pozadina, t.gornja.providnost),
    "--t-g-pod": `color-mix(in srgb, ${t.gornja.pozadina} 78%, black)`,
    "--t-g-tekst": t.gornja.tekst,
    "--t-g-akt": t.gornja.aktivno,
    "--t-d-bg": mix(t.donja.pozadina, t.donja.providnost),
    "--t-d-tekst": t.donja.tekst,
    "--t-d-akt": t.donja.aktivno,
    "--t-b-fill": dugme.fill,
    "--t-b-boja": dugme.boja,
    "--t-b-ring": dugme.ring,
    "--t-b-radius": OBLICI.find((o) => o.id === d.oblik)?.radijus ?? "8px",
  };
}
