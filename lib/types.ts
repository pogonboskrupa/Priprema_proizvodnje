// Firestore document IDs are strings
export type VrstaRada = 'DOZNAKA' | 'VLAKA' | 'GODISNJI' | 'KANCELARIJA' | 'BOLOVANJE' | 'TEREN' | 'CLAN76' | 'PLACENO' | 'PRAZNIK';
export type VrstaPomocnog = 'TEREN' | 'GODISNJI' | 'BOLOVANJE' | 'KANCELARIJA' | 'NEOPRAVDANO' | 'OSTALO';
export type PeriodIzvjestaja = 'sedmicno' | 'mjesecno' | 'godisnje';
export type UserRole = 'admin' | 'worker';

export interface Korisnik {
  id: string;
  ime: string;
  fullName: string;
  title: string;
  pin: string;
  role: UserRole;
  operater?: boolean;
  sihter?: boolean;
  /** Vidi sedmični i mjesečni izvještaj svih projektanata (kao admin) */
  izvjestaji?: boolean;
  /** Šumarija; admin bez šumarije je super admin (vidi sve) */
  sumarijaId?: string;
  avatar: string;
  odjeliIds: string[];
  /** Stara rješenja bez godine (važe za 2026) — čitaj kroz projektantOdjela() */
  odjeliRjesenjaIds?: string[];
  lastLoginAt?: string;
  lastOnlineAt?: string;
  arhiviran?: boolean;
  /** Godišnji plan doznake u ha, ključ je godina ("2026") */
  planHaPoGodini?: Record<string, number>;
  /** Dana godišnjeg odmora po ugovoru; ključ je godina početka GO perioda (1. 7.) */
  goDanaPoUgovoru?: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

export interface Ostvareno { ha: number; stabala: number; km: number }

/** Ko je i kad zaključao plan jedne godine */
export interface BravaPlana { korisnikId: string; datum: string }

/** Odjel u planu jedne godine doznake (siječe se godinu kasnije); čitaj kroz lib/plan-sjece */
export interface OdjelGodina {
  /** m³ */
  plan_cet?: number;
  plan_lis?: number;
  real_cet?: number;
  real_lis?: number;
  uPlanu?: boolean;
  /** Površina samo za ovaj plan (npr. ostatak nezavršenog odjela); bez nje važi površina odjela */
  povrsina?: number;
  /** Godina doznake iz koje je ostatak prenesen */
  prenesenoIz?: number;
  /** Dan prenosa "YYYY-MM-DD": rad do tada pripada starom planu */
  prenesenoDana?: string;
  /** Zapisano pri zaključavanju plana */
  ostvareno?: Ostvareno;
  doznaceno?: boolean;
  vlakeProjektovane?: boolean;
  /** Projektant s rješenjem; null = izričito nije dodijeljen */
  projektantId?: string | null;
}

export interface Odjel {
  id: string;
  gj: string;   // gospodarska jedinica
  sumarijaId?: string;
  broj: string;
  povrsina: number;
  /** Stara polja bez godine — čitaj kroz odjelZaGodinu() */
  plan_cet?: number;
  plan_lis?: number;
  real_cet?: number;
  real_lis?: number;
  /** Ključ je godina doznake ("2027") */
  poGodini?: Record<string, OdjelGodina>;
  /** Staro, bez godine — čitaj kroz odjelZaGodinu() */
  doznaceno?: boolean;
  vlakeProjektovane?: boolean;
  arhiviran?: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { inzinjeri: number; unosi: number };
  /** Datum (YYYY-MM-DD) zadnjeg unosa u odjelu; puni se samo uz getOdjeli({ saBrojem }) */
  zadnjiRad?: string;
}

export interface Inzinjer {
  id: string;
  ime: string;
  prezime: string;
  email: string | null;
  odjelId: string;
  korisnikId?: string | null;
  planHa?: number;
  rjesenje?: boolean;
  createdAt: string;
  updatedAt: string;
  odjel?: Odjel;
}

export interface UnosRada {
  id: string;
  datum: string; // ISO string
  vrsta: VrstaRada;
  inzinjerId: string;
  odjelId: string;
  brojStabala?: number | null;
  hektari?: number | null;
  kilometri?: number | null;
  napomena?: string | null;
  createdById?: string | null;
  createdByRole?: UserRole | null;
  updatedById?: string | null;
  updatedByRole?: UserRole | null;
  createdAt: string;
  updatedAt: string;
  inzinjer?: Inzinjer;
  korisnik?: Korisnik;
  creator?: Korisnik;
  updater?: Korisnik;
  odjel?: Odjel;
}

export interface PomocniRadnik {
  id: string;
  ime: string;
  prezime: string;
  aktivan: boolean;
  /** ID korisnika (projektanta) s kojim radnik radi */
  projektantId?: string | null;
  /** Šofer (vodi se na istoj listi); bez polja = pomoćni radnik */
  sofer?: boolean;
  /** Šumarija; bez polja = zadana (Bosanska Krupa) */
  sumarijaId?: string;
  createdAt: string;
  updatedAt: string;
}

/** Šihta pomoćnog radnika za jedan mjesec. ID = "${radnikId}_${godina}_${mjesec}" */
export interface SihtaPomocnog {
  id: string;
  radnikId: string;
  godina: number;
  mjesec: number;
  /** ključ = broj dana ("1"–"31"), vrijednost = vrsta aktivnosti */
  dani: Record<string, VrstaPomocnog>;
  updatedAt: string;
}

export interface UnosRadaForm {
  datum: string;
  vrsta: VrstaRada;
  inzinjerId: string;
  odjelId?: string;
  brojStabala?: number;
  hektari?: number;
  kilometri?: number;
  napomena?: string;
  createdById?: string;
  createdByRole?: UserRole;
}
