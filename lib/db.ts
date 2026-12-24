import {
  getAll,
  getAllFresh,
  getById,
  create,
  update,
  remove,
  queryCol,
  queryColFresh,
  queryColCache,
  unosiScope,
  Timestamp,
  where,
  orderBy,
  db,
  doc,
  authReady,
  runTransaction,
  upisiPaket,
  noviId,
  arrayUnion,
  setDocById,
  deleteField,
  onSnapshot,
  collection,
} from './firebase';
import type { Odjel, OdjelGodina, Inzinjer, UnosRada, UnosRadaForm, Korisnik, BravaPlana, PomocniRadnik, VrstaPomocnog, VrstaRada } from './types';
import { localDateStr, cmpOdjel } from './format';
import { EVIDENCIJA_OD } from './godine';
import { projektantOdjela, staraRjesenja, type StavkaPlana } from './plan-sjece';
import { napredakPlana, ostvarenoPoPlanu, planUnosa, snimakZaArhivu, type RadUOdjelu } from './arhiva-plana';
import { ODSUSTVA } from './vrste';
import { agregirajPoSumarijama, type RedSumarije, type UnosZaZbir } from './po-sumarijama';
import { saZadanim, zadanePostavke, ZADANE_POSTAVKE, type IzvjestajPostavke } from './izvjestaj-postavke';
import { ocistiTeme, type Tema, type Teme } from './izgled';
import { jeZakljucan, jeAdminSesija, ZakljucanMjesecError, ZakljucanPlanError, type ZakljucanoDo } from './zakljucavanje';
import { aktivniOpseg, uOpsegu, sumarijaOd, jeProjektant, postavkeDocId, DEFAULT_SUMARIJA_ID, DEFAULT_SUMARIJA_NAZIV, type Sumarija } from './sumarija';

// ── Unosi: normalizacija ID-a projektanta ────────────────────────────────────
// Stariji unosi su vezani za inzinjeri.id; svi ekrani filtriraju po korisnik.id,
// pa se ID ovdje svodi na korisnika (baza se ne mijenja).
async function queryUnosi(constraints: Parameters<typeof queryCol>[1]) {
  const scope = await unosiScope();
  const raw = scope.kind === 'own'
    // projektant: samo vlastiti unosi, iz cache-a koji puni sync listener
    // (serverski upit "in + datum" bi tražio composite index)
    ? await queryColCache('unosi', [where('inzinjerId', 'in', scope.ids), ...constraints])
    : await queryCol('unosi', constraints);
  return normalizujProjektante(raw);
}

async function normalizujProjektante(raw: Record<string, unknown>[]) {
  const [inzinjeri, users] = await Promise.all([getAll('inzinjeri'), aktivniOpseg() === null ? Promise.resolve([]) : getAll('users')]);
  const owner = new Map<string, string>();
  for (const i of inzinjeri) if (i.korisnikId) owner.set(i.id as string, i.korisnikId as string);
  const mapirano = owner.size
    ? raw.map((u) => {
        const k = owner.get(u.inzinjerId as string);
        return k ? { ...u, inzinjerId: k } : u;
      })
    : raw;
  // unosi pripadaju šumariji svog projektanta; nepoznat projektant se ne skriva
  const izvanOpsega = new Set(users.filter((k) => !uOpsegu([k]).length).map((k) => k.id as string));
  return izvanOpsega.size ? mapirano.filter((u) => !izvanOpsega.has(u.inzinjerId as string)) : mapirano;
}

// Svi ekrani čitaju korisnike i odjele kroz ove funkcije — samo aktivna šumarija
export const korisniciOpseg = async () => uOpsegu(await getAll('users'));
const odjeliOpseg = async () => uOpsegu(await getAll('odjeli'));

// ── Korisnici ─────────────────────────────────────────────────────────────────

export async function getKorisnici(opts: { ukljuciArhivirane?: boolean } = {}): Promise<Korisnik[]> {
  const raw = uOpsegu(await getAllFresh('users'));
  return (raw as unknown as Korisnik[])
    .filter((k) => opts.ukljuciArhivirane || !k.arhiviran)
    .sort((a, b) => a.ime.localeCompare(b.ime));
}

// Arhivirani projektant ostaje u izvještajima samo za periode u kojima ima unose
function isReportWorker(k: Korisnik, hasData: boolean): boolean {
  return jeProjektant(k) && (!k.arhiviran || hasData);
}

export async function getKorisnik(id: string): Promise<Korisnik | null> {
  const raw = await getById('users', id);
  return raw ? (raw as unknown as Korisnik) : null;
}

export async function getKorisnikByIme(ime: string): Promise<Korisnik | null> {
  const all = await queryColFresh('users', [where('ime', '==', ime.toUpperCase())]);
  return all.length ? all[0] as unknown as Korisnik : null;
}

export async function createKorisnik(data: Omit<Korisnik, 'id' | 'createdAt' | 'updatedAt'>): Promise<Korisnik> {
  const raw = await create('users', data as unknown as Record<string, unknown>);
  return raw as unknown as Korisnik;
}

export async function updateKorisnik(id: string, data: Partial<Omit<Korisnik, 'id' | 'createdAt'>>): Promise<Korisnik> {
  const raw = await update('users', id, data as Record<string, unknown>);
  return raw as unknown as Korisnik;
}

export async function arhivirajKorisnika(k: Korisnik, arhiviran: boolean): Promise<void> {
  if (arhiviran) {
    // oslobodi odjele u tekućim i budućim planovima; prošle godine pamte ko je radio
    const tekuca = new Date().getFullYear();
    const odjeli = (await getAllFresh('odjeli')) as unknown as Odjel[];
    const stara = staraRjesenja([k]);
    for (const o of odjeli) {
      const godine = [...new Set([...Object.keys(o.poGodini ?? {}).map(Number), EVIDENCIJA_OD])];
      for (const g of godine) {
        if (g >= tekuca && projektantOdjela(o, g, stara) === k.id) await postaviProjektanta(o.id, g, null, k.id);
      }
    }
  }
  await update('users', k.id, { arhiviran });
}

// ── Rješenja (jedan projektant po odjelu i godini) ────────────────────────────

export type RjesenjeResult = { ok: true } | { ok: false; ownerId: string };

/**
 * Projektant dobija odjel u listu "Moji odjeli" samo za tekući i naredni plan. Odjeli iz kasnijih planova
 * pojave se sami kad njihova godina dođe (stranica čita i rješenja), da lista ne bude puna unaprijed.
 */
const uMojeOdjele = (godina: number) => godina <= new Date().getFullYear() + 1;

/**
 * Projektant s rješenjem za odjel u planu jedne godine (null = ukloni). Transakcija nad odjelom:
 * dva istovremena preuzimanja ne mogu oba proći.
 * samoZa: mijenja samo ako je odjel slobodan ili ga već ima taj korisnik; bez njega (admin) uvijek.
 */
export async function postaviProjektanta(
  odjelId: string, godina: number, korisnikId: string | null, samoZa?: string,
): Promise<RjesenjeResult> {
  await authReady();
  await provjeriPlanOdjela(godina, [odjelId]);
  const stara = godina === EVIDENCIJA_OD
    ? staraRjesenja((await getAllFresh('users')) as unknown as Korisnik[])
    : new Map<string, string>();
  const ref = doc(db, 'odjeli', odjelId);

  return runTransaction(db, async (tx): Promise<RjesenjeResult> => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Odjel ne postoji');
    const vlasnik = projektantOdjela({ ...snap.data(), id: odjelId } as Odjel, godina, stara);
    if (samoZa && vlasnik && vlasnik !== samoZa) return { ok: false, ownerId: vlasnik };
    const updatedAt = Timestamp.now();
    tx.update(ref, { [`poGodini.${godina}.projektantId`]: korisnikId, updatedAt });
    if (korisnikId && uMojeOdjele(godina)) tx.update(doc(db, 'users', korisnikId), { odjeliIds: arrayUnion(odjelId), updatedAt });
    return { ok: true };
  });
}

// ── Šumarije ──────────────────────────────────────────────────────────────────
// Zadana šumarija postoji i bez dokumenta; dokument nastaje tek pri preimenovanju.

export async function getSumarije(opts: { ukljuciArhivirane?: boolean } = {}): Promise<Sumarija[]> {
  const raw = (await getAll('sumarije')) as unknown as Sumarija[];
  const lista = raw.some((x) => x.id === DEFAULT_SUMARIJA_ID)
    ? raw
    : [{ id: DEFAULT_SUMARIJA_ID, naziv: DEFAULT_SUMARIJA_NAZIV }, ...raw];
  return lista
    .filter((x) => opts.ukljuciArhivirane || !x.arhivirana)
    .sort((a, b) => (a.id === DEFAULT_SUMARIJA_ID ? -1 : b.id === DEFAULT_SUMARIJA_ID ? 1 : a.naziv.localeCompare(b.naziv, 'bs')));
}

export async function createSumarija(naziv: string): Promise<Sumarija> {
  const raw = await create('sumarije', { naziv: naziv.trim() });
  return raw as unknown as Sumarija;
}

export async function updateSumarija(id: string, data: { naziv?: string; arhivirana?: boolean }): Promise<void> {
  // setDocById s merge: radi i za zadanu šumariju koja još nema dokument
  await setDocById('sumarije', id, data as Record<string, unknown>, { merge: true });
}

/** Svi korisnici, uključujući arhivirane i neovisno o aktivnom opsegu — samo za upravljanje šumarijama */
export async function getSviKorisnici(): Promise<Korisnik[]> {
  return (await getAllFresh('users')) as unknown as Korisnik[];
}

// ── Odjeli ────────────────────────────────────────────────────────────────────

export async function getOdjeli(opts: { ukljuciArhivirane?: boolean; saBrojem?: boolean } = {}): Promise<Odjel[]> {
  // brojanje prolazi kroz sve unose — samo stranica Odjeli ga traži
  const [odjeliRaw, inzinjeriRaw, unosiRaw] = await Promise.all([
    odjeliOpseg(),
    opts.saBrojem ? getAll('inzinjeri') : Promise.resolve([]),
    opts.saBrojem ? queryUnosi([]) : Promise.resolve([]),
  ]);
  const unosiPoOdjelu = new Map<string, number>();
  const zadnjiPoOdjelu = new Map<string, string>();
  for (const u of unosiRaw) {
    const oid = u.odjelId as string;
    unosiPoOdjelu.set(oid, (unosiPoOdjelu.get(oid) ?? 0) + 1);
    const d = String(u.datum ?? '').slice(0, 10);
    if (d > (zadnjiPoOdjelu.get(oid) ?? '')) zadnjiPoOdjelu.set(oid, d);
  }

  return odjeliRaw
    .filter((o) => opts.ukljuciArhivirane || !o.arhiviran)
    .map((o) => ({
      ...(o as unknown as Odjel),
      ...(opts.saBrojem && {
        _count: {
          inzinjeri: inzinjeriRaw.filter((i) => i.odjelId === o.id).length,
          unosi: unosiPoOdjelu.get(o.id as string) ?? 0,
        },
        zadnjiRad: zadnjiPoOdjelu.get(o.id as string),
      }),
    }))
    .sort(cmpOdjel);
}

// bez izričitog "nije u planu" odjel dodan za kasniju godinu pojavio bi se i u 2026
const planNovogOdjela = (godina: number, polja: OdjelGodina): Record<string, OdjelGodina> =>
  ({ [EVIDENCIJA_OD]: { uPlanu: false }, [godina]: { ...polja, uPlanu: true } });

/** Novi odjel ulazi u plan zadane godine doznake */
export async function createOdjel(data: { gj: string; broj: string; povrsina: number }, godina: number): Promise<Odjel> {
  const sumarijaId = aktivniOpseg();
  await provjeriPlan(godina, [sumarijaOd({ sumarijaId })]);
  const raw = await create('odjeli', { ...data, poGodini: planNovogOdjela(godina, {}), ...(sumarijaId && { sumarijaId }) } as Record<string, unknown>);
  return raw as unknown as Odjel;
}

export async function updateOdjel(
  id: string,
  data: { gj?: string; broj?: string; povrsina?: number }
): Promise<Odjel> {
  const raw = await update('odjeli', id, data as Record<string, unknown>);
  return raw as unknown as Odjel;
}

const poljaGodine = (godina: number, g: OdjelGodina): Record<string, unknown> =>
  Object.fromEntries(Object.entries(g).map(([k, v]) => [`poGodini.${godina}.${k}`, v]));

/** Cijela lista (Excel ili prenos) kao jedan upis, da prekid ne ostavi pola plana */
export async function upisiUPlan(godina: number, stavke: readonly StavkaPlana[]): Promise<void> {
  const sumarijaId = aktivniOpseg();
  await provjeriPlan(godina, [sumarijaOd({ sumarijaId })]);
  await provjeriPlanOdjela(godina, stavke.flatMap((s) => ('id' in s ? [s.id] : [])));
  const odjeli = stavke.map((s) => 'id' in s
    ? { col: 'odjeli', id: s.id, projektantId: s.polja.projektantId, data: poljaGodine(godina, { ...s.polja, uPlanu: true }) }
    : { col: 'odjeli', id: noviId('odjeli'), projektantId: s.polja.projektantId, novi: true,
        data: { ...s.novi, poGodini: planNovogOdjela(godina, s.polja), ...(sumarijaId && { sumarijaId }) } });
  // projektant dobija odjele i u svoju listu "Moji odjeli"
  const poKorisniku = new Map<string, string[]>();
  for (const o of odjeli) if (o.projektantId && uMojeOdjele(godina)) poKorisniku.set(o.projektantId, [...(poKorisniku.get(o.projektantId) ?? []), o.id]);
  await upisiPaket([
    ...odjeli,
    ...[...poKorisniku].map(([id, ids]) => ({ col: 'users', id, data: { odjeliIds: arrayUnion(...ids) } })),
  ]);
}

/** Mijenja samo navedena polja te godine; ostala polja i ostale godine ostaju */
export async function updateOdjelGodina(
  id: string, year: number, g: Omit<OdjelGodina, 'projektantId'>, povrsina?: number,
): Promise<void> {
  await provjeriPlanOdjela(year, [id]);
  await update('odjeli', id, { ...poljaGodine(year, g), ...(povrsina !== undefined && { povrsina }) });
}

export async function arhivirajOdjel(id: string, arhiviran: boolean): Promise<void> {
  await update('odjeli', id, { arhiviran });
}

// ── Inžinjeri ─────────────────────────────────────────────────────────────────

export async function getInzinjeriByKorisnikId(korisnikId: string): Promise<Inzinjer[]> {
  const [inzinjeriRaw, odjeliRaw] = await Promise.all([
    queryCol('inzinjeri', [where('korisnikId', '==', korisnikId)]),
    odjeliOpseg(),
  ]);
  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o]));
  return inzinjeriRaw.map((i) => ({
    ...(i as unknown as Inzinjer),
    odjel: odMap[i.odjelId as string] as unknown as Odjel,
  }));
}

export interface PlanProjektantRed {
  korisnikId: string;
  ime: string;
  odjeli: string[];
  planHa: number;
  odradjeno: number;
  odradjenoKm: number;
  arhiviran: boolean;
}

// Plan se čuva po godini u users.planHaPoGodini; stari plan (inzinjeri.planHa, bez godine) je fallback
export async function getGodisnjePlanPoProjektantu(year: number): Promise<PlanProjektantRed[]> {
  const od = new Date(year, 0, 1);
  const do_ = new Date(year, 11, 31, 23, 59, 59, 999);

  const [unosiRaw, usersRaw, inzinjeriRaw, odjeliRaw] = await Promise.all([
    queryUnosi( [
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
    ]),
    getAllFresh('users').then(uOpsegu),
    getAll('inzinjeri'),
    odjeliOpseg(),
  ]);

  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o as unknown as Odjel]));
  const inzinjeri = inzinjeriRaw as unknown as Inzinjer[];

  const acc = new Map<string, { ha: number; km: number; odjeli: Set<string> }>();
  for (const u of unosiRaw) {
    const id = u.inzinjerId as string;
    const a = acc.get(id) ?? { ha: 0, km: 0, odjeli: new Set<string>() };
    if (u.vrsta === 'DOZNAKA') a.ha += Number(u.hektari) || 0;
    else if (u.vrsta === 'VLAKA') a.km += Number(u.kilometri) || 0;
    if ((u.vrsta === 'DOZNAKA' || u.vrsta === 'VLAKA') && u.odjelId) a.odjeli.add(u.odjelId as string);
    acc.set(id, a);
  }

  return (usersRaw as unknown as Korisnik[])
    .filter((k) => isReportWorker(k, acc.has(k.id)))
    .map((k) => {
      const a = acc.get(k.id);
      const legacyPlan = inzinjeri
        .filter((i) => i.korisnikId === k.id)
        .reduce((s, i) => s + (Number(i.planHa) || 0), 0);
      const planZaGodinu = k.planHaPoGodini?.[String(year)];
      return {
        korisnikId: k.id,
        ime: k.fullName || k.ime,
        odjeli: [...(a?.odjeli ?? [])]
          .map((id) => odMap[id] ? `${odMap[id].gj}/${odMap[id].broj}` : '')
          .filter(Boolean)
          .sort(),
        planHa: planZaGodinu ?? legacyPlan,
        odradjeno: a?.ha ?? 0,
        odradjenoKm: a?.km ?? 0,
        arhiviran: !!k.arhiviran,
      };
    })
    .sort((a, b) => a.ime.localeCompare(b.ime));
}

export async function setPlanHa(korisnikId: string, year: number, planHa: number): Promise<void> {
  const k = await getById('users', korisnikId);
  if (k) await provjeriPlan(year, [sumarijaOd(k)]);
  // dotted path mijenja samo tu godinu, ostale ostaju
  await update('users', korisnikId, { [`planHaPoGodini.${year}`]: planHa });
}

// ── Zaključavanje plana godine (arhiva) ───────────────────────────────────────
// Dokument po šumariji: postavke/plan_zakljucan → { godine: { "2026": { korisnikId, datum } } }.
// Za razliku od mjeseci važi i za admina: plan mijenjaju samo admini, pa brava inače ne bi ništa čuvala.

const BRAVE_DOC = 'plan_zakljucan';
/** Ključ je godina doznake */
export type BravePlana = Record<string, BravaPlana>;

async function provjeriPlan(godina: number, sumarije: readonly string[]) {
  for (const s of new Set(sumarije)) {
    const raw = await getById('postavke', postavkeDocId(BRAVE_DOC, s)).catch(() => null);
    if ((raw?.godine as BravePlana | undefined)?.[String(godina)]) throw new ZakljucanPlanError(godina);
  }
}

async function provjeriPlanOdjela(godina: number, ids: readonly string[]) {
  if (!ids.length) return;
  const trazeni = new Set(ids);
  await provjeriPlan(godina, (await getAll('odjeli')).filter((o) => trazeni.has(o.id as string)).map(sumarijaOd));
}

/** Uživo: brave svih šumarija, ključ mape je šumarija */
export function pratiBravePlanova(cb: (b: ReadonlyMap<string, BravePlana>) => void): () => void {
  let unsub: (() => void) | null = null;
  let stopped = false;
  authReady().then(() => {
    if (stopped) return;
    unsub = onSnapshot(collection(db, 'postavke'), (snap) => {
      cb(new Map(snap.docs
        .filter((d) => d.id === BRAVE_DOC || d.id.startsWith(`${BRAVE_DOC}__`))
        .map((d) => [d.id.slice(BRAVE_DOC.length + 2) || DEFAULT_SUMARIJA_ID, (d.data().godine as BravePlana | undefined) ?? {}])));
    }, () => { /* bez mreže ostaje zadnje poznato stanje */ });
  });
  return () => { stopped = true; unsub?.(); };
}

/** Sva doznaka i vlake u opsegu, za poređenje s planom */
export async function getRadUOdjelima(): Promise<RadUOdjelu[]> {
  return (await queryUnosi([])).filter((u) => u.odjelId) as unknown as RadUOdjelu[];
}

/** Zapisuje konačno stanje svakog odjela i zaključava plan godine za aktivnu šumariju */
export async function zakljuciPlan(godina: number, korisnikId: string): Promise<void> {
  const sumarijaId = aktivniOpseg();
  if (!sumarijaId) throw new Error('Plan se zaključava po šumariji');
  await provjeriPlan(godina, [sumarijaId]);
  const [odjeliRaw, users, rad] = await Promise.all([getAllFresh('odjeli'), getAllFresh('users'), getRadUOdjelima()]);
  const odjeli = uOpsegu(odjeliRaw) as unknown as Odjel[];
  const stara = staraRjesenja(users as unknown as Korisnik[]);
  const ostvareno = ostvarenoPoPlanu(odjeli, rad);
  await upisiPaket([
    ...odjeli.flatMap((o) => {
      const g = snimakZaArhivu(o, godina, ostvareno, stara);
      return g ? [{ col: 'odjeli', id: o.id, data: poljaGodine(godina, g) }] : [];
    }),
    // brava zadnja: kod velike liste (više paketa) plan nije zaključan dok svi odjeli nisu zapisani
    { col: 'postavke', id: postavkeDocId(BRAVE_DOC), spoji: true, data: { godine: { [godina]: { korisnikId, datum: localDateStr() } } } },
  ]);
}

export async function otkljucajPlan(godina: number): Promise<void> {
  if (!aktivniOpseg()) throw new Error('Plan se otključava po šumariji');
  await setDocById('postavke', postavkeDocId(BRAVE_DOC), { godine: { [godina]: deleteField() } }, { merge: true });
}

// ── Zaključavanje prošlih mjeseci ─────────────────────────────────────────────
// Jedan dokument postavke/zakljucavanje; 'postavke' prati sync listener, pa je cache svjež.

const ZAKLJ_DOC = 'zakljucavanje';

export async function getZakljucanoDo(sumarijaId: string | null = aktivniOpseg()): Promise<ZakljucanoDo> {
  const raw = await getById('postavke', postavkeDocId(ZAKLJ_DOC, sumarijaId)).catch(() => null);
  return (raw?.zakljucanoDo as string | null | undefined) ?? null;
}

export async function setZakljucanoDo(zakljucanoDo: ZakljucanoDo, korisnikId: string): Promise<void> {
  await setDocById('postavke', postavkeDocId(ZAKLJ_DOC), { zakljucanoDo, zakljucaoId: korisnikId });
}

/** Uživo: promjena na drugom uređaju odmah zaključa/otključa ekran */
export function pratiZakljucavanje(cb: (z: ZakljucanoDo) => void): () => void {
  let unsub: (() => void) | null = null;
  let stopped = false;
  authReady().then(() => {
    if (stopped) return;
    unsub = onSnapshot(doc(db, 'postavke', postavkeDocId(ZAKLJ_DOC)),
      (s) => cb((s.data()?.zakljucanoDo as string | null | undefined) ?? null),
      () => { /* bez mreže ostaje zadnje poznato stanje */ });
  });
  return () => { stopped = true; unsub?.(); };
}

// ── Postavke sedmičnog i mjesečnog izvještaja (postavke/izvjestaji) ─────────────

const IZVJ_DOC = 'izvjestaji';

/** Zadano zaglavlje aktivne šumarije (iz njenog naziva); zadana šumarija i "Sve šumarije" imaju tekst za Bosansku Krupu */
export async function getZadanePostavke(): Promise<IzvjestajPostavke> {
  const opseg = aktivniOpseg();
  if (!opseg || opseg === DEFAULT_SUMARIJA_ID) return ZADANE_POSTAVKE;
  const naziv = (await getSumarije().catch(() => [])).find((s) => s.id === opseg)?.naziv;
  return zadanePostavke(naziv);
}

export function pratiIzvjestajPostavke(cb: (p: IzvjestajPostavke) => void): () => void {
  let unsub: (() => void) | null = null;
  let stopped = false;
  authReady().then(async () => {
    const zadane = await getZadanePostavke();
    if (stopped) return;
    unsub = onSnapshot(doc(db, 'postavke', postavkeDocId(IZVJ_DOC)),
      (s) => cb(saZadanim(s.data(), zadane)),
      () => { /* bez mreže ostaju zadnje poznate postavke */ });
  });
  return () => { stopped = true; unsub?.(); };
}

// ── Izgled (Postavke → Editor) ────────────────────────────────────────────────
// Jedan dokument za cijelu aplikaciju; ključ mape je profil (vidi lib/izgled.ts)

const IZGLED_DOC = 'izgled';

/** Uživo: promjena u editoru odmah se primjenjuje kod svih otvorenih aplikacija */
export function pratiIzgled(cb: (teme: Teme) => void): () => void {
  let unsub: (() => void) | null = null;
  let stopped = false;
  authReady().then(() => {
    if (stopped) return;
    unsub = onSnapshot(doc(db, 'postavke', IZGLED_DOC),
      (s) => cb(ocistiTeme(s.data()?.teme)),
      () => { /* bez mreže ostaje zadnja poznata tema */ });
  });
  return () => { stopped = true; unsub?.(); };
}

export async function sacuvajTemu(kljuc: string, tema: Tema): Promise<void> {
  await setDocById('postavke', IZGLED_DOC, { teme: { [kljuc]: tema } }, { merge: true });
}

export async function ukloniTemu(kljuc: string): Promise<void> {
  await setDocById('postavke', IZGLED_DOC, { teme: { [kljuc]: deleteField() } }, { merge: true });
}

export async function setIzvjestajPostavke(p: IzvjestajPostavke): Promise<void> {
  await setDocById('postavke', postavkeDocId(IZVJ_DOC), { ...p });
}

// Zadnja linija odbrane: ekrani sakrivaju dugmad, ali svaki upis prolazi ovdje
async function provjeriOtkljucano(...datumi: string[]) {
  if (jeAdminSesija()) return;
  const z = await getZakljucanoDo();
  const d = datumi.find((x) => jeZakljucan(x, z));
  if (d) throw new ZakljucanMjesecError(d);
}

async function datumUnosa(id: string): Promise<string | null> {
  const u = await getById('unosi', id).catch(() => null);
  return (u?.datum as string | undefined)?.slice(0, 10) ?? null;
}

// ── Unosi ─────────────────────────────────────────────────────────────────────

export async function getUnosi(): Promise<UnosRada[]> {
  const [unosiRaw, inzinjeriRaw, odjeliRaw, korisnaciRaw] = await Promise.all([
    queryUnosi( [orderBy('datum', 'desc')]),
    getAll('inzinjeri'),
    odjeliOpseg(),
    korisniciOpseg(),
  ]);

  const inzMap = Object.fromEntries(inzinjeriRaw.map((i) => [i.id as string, i]));
  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o]));
  const korMap = Object.fromEntries(korisnaciRaw.map((k) => [k.id as string, k]));

  return unosiRaw.map((u) => ({
    ...(u as unknown as UnosRada),
    inzinjer: inzMap[u.inzinjerId as string] as unknown as Inzinjer,
    korisnik: korMap[u.inzinjerId as string] as unknown as Korisnik,
    creator: korMap[u.createdById as string] as unknown as Korisnik,
    updater: korMap[u.updatedById as string] as unknown as Korisnik,
    odjel: odMap[u.odjelId as string] as unknown as Odjel,
  }));
}

export async function createUnos(form: UnosRadaForm): Promise<UnosRada> {
  await provjeriOtkljucano(form.datum);
  const datum = Timestamp.fromDate(new Date(form.datum));
  const data: Record<string, unknown> = {
    datum,
    vrsta: form.vrsta,
    inzinjerId: form.inzinjerId,
    odjelId: form.odjelId || null,
    napomena: form.napomena || null,
    brojStabala: null,
    hektari: null,
    kilometri: null,
    createdById: form.createdById ?? null,
    createdByRole: form.createdByRole ?? null,
  };

  if (form.vrsta === 'DOZNAKA') {
    data.brojStabala = Number(form.brojStabala) || null;
    data.hektari = Number(form.hektari) || null;
  } else if (form.vrsta === 'VLAKA') {
    data.kilometri = Number(form.kilometri) || null;
  }
  // GODISNJI, KANCELARIJA, BOLOVANJE, TEREN — nema numeričkih polja

  const raw = await create('unosi', data);
  // upis je već u redu za slanje; offline promašaj cache-a ovdje ne smije prijaviti grešku
  const lookup = (col: string, id: string) => getById(col, id).catch(() => null);
  const [inzinjer, odjel, korisnik] = await Promise.all([
    lookup('inzinjeri', form.inzinjerId),
    form.odjelId ? lookup('odjeli', form.odjelId) : Promise.resolve(null),
    lookup('users', form.inzinjerId),
  ]);
  return {
    ...(raw as unknown as UnosRada),
    inzinjer: inzinjer as unknown as Inzinjer,
    korisnik: korisnik as unknown as Korisnik,
    odjel: odjel as unknown as Odjel,
  };
}

export async function deleteUnos(id: string): Promise<void> {
  const d = await datumUnosa(id);
  if (d) await provjeriOtkljucano(d);
  await remove('unosi', id);
}

export async function updateUnos(id: string, data: {
  vrsta?: string;
  inzinjerId?: string;
  odjelId?: string | null;
  brojStabala?: number | null;
  hektari?: number | null;
  kilometri?: number | null;
  napomena?: string | null;
  updatedById?: string | null;
  updatedByRole?: string | null;
}): Promise<void> {
  const d = await datumUnosa(id);
  if (d) await provjeriOtkljucano(d);
  await update('unosi', id, data as Record<string, unknown>);
}

export async function getUnosiZaDan(dateStr: string): Promise<UnosRada[]> {
  const [y, m, d] = dateStr.split('-').map(Number);
  const od = new Date(y, m - 1, d, 0, 0, 0, 0);
  const do_ = new Date(y, m - 1, d, 23, 59, 59, 999);

  const [unosiRaw, inzinjeriRaw, odjeliRaw, korisnaciRaw] = await Promise.all([
    queryUnosi( [
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
      orderBy('datum', 'asc'),
    ]),
    getAll('inzinjeri'),
    odjeliOpseg(),
    korisniciOpseg(),
  ]);

  const inzMap = Object.fromEntries(inzinjeriRaw.map((i) => [i.id as string, i]));
  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o]));
  const korMap = Object.fromEntries(korisnaciRaw.map((k) => [k.id as string, k]));

  return unosiRaw.map((u) => ({
    ...(u as unknown as UnosRada),
    inzinjer: inzMap[u.inzinjerId as string] as unknown as Inzinjer,
    korisnik: korMap[u.inzinjerId as string] as unknown as Korisnik,
    creator: korMap[u.createdById as string] as unknown as Korisnik,
    odjel: odMap[u.odjelId as string] as unknown as Odjel,
  }));
}

export interface ZadnjiDan {
  datum: string; // "YYYY-MM-DD"
  unosi: UnosRada[];
}

/**
 * Za svakog projektanta: zadnji dan (do danas) za koji ima unos i svi unosi tog dana.
 * Budući datumi (npr. unaprijed upisan godišnji) se ne računaju.
 */
export async function getZadnjiDanPoProjektantu(ids?: readonly string[], danaUnazad = 60): Promise<Record<string, ZadnjiDan>> {
  const now = new Date();
  const od = new Date(now.getFullYear(), now.getMonth(), now.getDate() - danaUnazad);
  const do_ = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const idSet = ids ? new Set(ids) : null;

  const [unosiRaw, odjeliRaw] = await Promise.all([
    queryUnosi(rasponDatuma(od, do_)),
    odjeliOpseg(),
  ]);
  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o]));

  const out: Record<string, ZadnjiDan> = {};
  for (const u of unosiRaw) {
    const id = u.inzinjerId as string;
    if (idSet && !idSet.has(id)) continue;
    const dan = (u.datum as string).slice(0, 10);
    const unos = { ...(u as unknown as UnosRada), odjel: odMap[u.odjelId as string] as unknown as Odjel };
    const cur = out[id];
    if (!cur || dan > cur.datum) out[id] = { datum: dan, unosi: [unos] };
    else if (dan === cur.datum) cur.unosi.push(unos);
  }
  return out;
}

// ── Rezime (početna stranica) ─────────────────────────────────────────────────

export interface MjesecniRezime {
  ha: number; stabala: number; km: number;
  /** Dani (projektant × dan), ne broj unosa — dva unosa istog dana su jedan dan */
  godisnji: number; kancelarija: number; bolovanje: number; teren: number;
  /** Dani na poslu: teren, kancelarija, doznaka ili vlaka */
  radniDani: number;
  ukupno: number;
}

function rezimeIzUnosa(unosi: Record<string, unknown>[]): MjesecniRezime {
  const r: MjesecniRezime = { ha: 0, stabala: 0, km: 0, godisnji: 0, kancelarija: 0, bolovanje: 0, teren: 0, radniDani: 0, ukupno: unosi.length };
  const vrstaDani = new Set<string>();
  const radni = new Set<string>();
  const brojac = { GODISNJI: 'godisnji', KANCELARIJA: 'kancelarija', BOLOVANJE: 'bolovanje', TEREN: 'teren' } as const;
  for (const u of unosi) {
    const vrsta = u.vrsta as string;
    const dan = `${u.inzinjerId}|${(u.datum as string).slice(0, 10)}`;
    if (vrsta === 'DOZNAKA') { r.ha += Number(u.hektari) || 0; r.stabala += Number(u.brojStabala) || 0; }
    else if (vrsta === 'VLAKA') r.km += Number(u.kilometri) || 0;
    const key = brojac[vrsta as keyof typeof brojac];
    if (key && !vrstaDani.has(`${dan}|${vrsta}`)) { vrstaDani.add(`${dan}|${vrsta}`); r[key]++; }
    if (!ODSUSTVA.has(vrsta as VrstaRada)) radni.add(dan);
  }
  r.radniDani = radni.size;
  return r;
}

function rasponDatuma(od: Date, do_: Date) {
  return [where('datum', '>=', Timestamp.fromDate(od)), where('datum', '<=', Timestamp.fromDate(do_))];
}

export function tekuciMjesec(now = new Date()): { od: Date; do_: Date } {
  return {
    od: new Date(now.getFullYear(), now.getMonth(), 1),
    do_: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999),
  };
}

// ids: korisnik.id + legacy inzinjer.id-evi; bez ids — svi unosi u opsegu sesije
export async function getRezimeZaPeriod(od: Date, do_: Date, ids?: readonly string[]): Promise<MjesecniRezime> {
  const unosi = await queryUnosi(rasponDatuma(od, do_));
  const idSet = ids && new Set(ids);
  return rezimeIzUnosa(idSet ? unosi.filter((u) => idSet.has(u.inzinjerId as string)) : unosi);
}

/**
 * svi: unosi svih projektanata server-first — za šihtera, čiji lokalni cache
 * (opseg "own") sadrži samo njegove unose
 */
export async function getUnosiZaMjesec(year: number, month: number, { svi = false } = {}): Promise<UnosRada[]> {
  const od = new Date(year, month - 1, 1);
  const do_ = new Date(year, month, 0);
  do_.setHours(23, 59, 59, 999);
  const raspon = [
    where('datum', '>=', Timestamp.fromDate(od)),
    where('datum', '<=', Timestamp.fromDate(do_)),
    orderBy('datum', 'asc'),
  ];

  const [unosiRaw, inzinjeriRaw, odjeliRaw, korisnaciRaw] = await Promise.all([
    svi ? queryColFresh('unosi', raspon).then(normalizujProjektante) : queryUnosi(raspon),
    getAll('inzinjeri'),
    odjeliOpseg(),
    korisniciOpseg(),
  ]);

  const inzMap = Object.fromEntries(inzinjeriRaw.map((i) => [i.id as string, i]));
  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o]));
  const korMap = Object.fromEntries(korisnaciRaw.map((k) => [k.id as string, k]));

  return unosiRaw.map((u) => ({
    ...(u as unknown as UnosRada),
    inzinjer: inzMap[u.inzinjerId as string] as unknown as Inzinjer,
    korisnik: korMap[u.inzinjerId as string] as unknown as Korisnik,
    creator: korMap[u.createdById as string] as unknown as Korisnik,
    updater: korMap[(u as Record<string, unknown>).updatedById as string] as unknown as Korisnik,
    odjel: odMap[u.odjelId as string] as unknown as Odjel,
  }));
}

// ── Pregled odjela ───────────────────────────────────────────────────────────

export interface OdjelPregledData {
  odjel: Odjel | null;
  unosi: UnosRada[];
}

/**
 * Svi unosi u odjelu, svih projektanata (kao Moji odjeli: rad u odjelu je zajednički).
 * Server-first jer projektantov cache ima samo njegove unose; offline pada na cache.
 */
export async function getOdjelPregled(odjelId: string): Promise<OdjelPregledData> {
  const [raw, odjelRaw, usersRaw] = await Promise.all([
    queryColFresh('unosi', [where('odjelId', '==', odjelId)]),
    getById('odjeli', odjelId).catch(() => null),
    korisniciOpseg(),
  ]);
  // odjel druge šumarije (npr. otvoren direktnim linkom) se ne prikazuje
  const opseg = aktivniOpseg();
  if (odjelRaw && opseg !== null && sumarijaOd(odjelRaw) !== opseg) return { odjel: null, unosi: [] };
  const korMap = Object.fromEntries(usersRaw.map((k) => [k.id as string, k as unknown as Korisnik]));
  const unosi = (await normalizujProjektante(raw)).map((u) => ({
    ...(u as unknown as UnosRada),
    korisnik: korMap[u.inzinjerId as string],
    creator: korMap[u.createdById as string],
  }));
  unosi.sort((a, b) => a.datum.localeCompare(b.datum));
  return { odjel: odjelRaw as unknown as Odjel | null, unosi };
}

// ── Šihtarica ────────────────────────────────────────────────────────────────

export async function getSihtarica(korisnikId: string, year: number, month: number): Promise<UnosRada[]> {
  return (await getUnosiZaMjesec(year, month)).filter((u) => u.inzinjerId === korisnikId);
}

// Filter samo po vrsti (jedno polje) — upit ne traži composite index; datum se filtrira u goPeriod
export async function getGodisnjiUnosi(korisnikId: string): Promise<UnosRada[]> {
  const raw = await queryUnosi([where('vrsta', '==', 'GODISNJI')]);
  return (raw as unknown as UnosRada[]).filter((u) => u.inzinjerId === korisnikId);
}

export async function setGoDanaPoUgovoru(korisnikId: string, periodGodina: number, dana: number | null): Promise<void> {
  await update('users', korisnikId, { [`goDanaPoUgovoru.${periodGodina}`]: dana });
}

// ── Moji odjeli ──────────────────────────────────────────────────────────────

export async function getMojiOdjeliData(): Promise<{
  odjeli: Odjel[];
  korisnici: Korisnik[];
}> {
  const [odjeliRaw, korisnaciRaw] = await Promise.all([odjeliOpseg(), korisniciOpseg()]);
  const odjeli = (odjeliRaw as unknown as Odjel[]).sort(cmpOdjel);
  return { odjeli, korisnici: korisnaciRaw as unknown as Korisnik[] };
}

export type OdjelUcinak = { ha: number; stabala: number; km: number; zadnjiRad?: string };

/**
 * Rad svih projektanata, ali samo u traženim odjelima (ne cijela baza). Broji se rad koji pripada planu
 * date godine (null = sav rad); zadnjiRad je zadnji dan rada bez obzira na plan.
 */
export async function getUcinakPoOdjelima(
  stavke: readonly { odjel: Odjel; godina: number | null }[],
): Promise<Record<string, OdjelUcinak>> {
  const poId = new Map(stavke.map((s) => [s.odjel.id, s]));
  const odjelIds = [...poId.keys()];
  const chunks: string[][] = [];
  for (let i = 0; i < odjelIds.length; i += 30) chunks.push(odjelIds.slice(i, i + 30)); // limit za "in"
  const results = await Promise.all(chunks.map((c) => queryColFresh('unosi', [where('odjelId', 'in', c)])));

  const stats: Record<string, OdjelUcinak> = {};
  for (const u of results.flat()) {
    const odjelId = u.odjelId as string;
    const d = String(u.datum ?? '').slice(0, 10);
    if (!stats[odjelId]) stats[odjelId] = { ha: 0, stabala: 0, km: 0 };
    if (d > (stats[odjelId].zadnjiRad ?? '')) stats[odjelId].zadnjiRad = d;
    const s = poId.get(odjelId);
    if (!s || (s.godina !== null && planUnosa(s.odjel, d) !== s.godina)) continue;
    if (u.vrsta === 'DOZNAKA') {
      stats[odjelId].ha += Number(u.hektari) || 0;
      stats[odjelId].stabala += Number(u.brojStabala) || 0;
    } else if (u.vrsta === 'VLAKA') {
      stats[odjelId].km += Number(u.kilometri) || 0;
    }
  }
  return stats;
}

// ── Sedmična tabela ──────────────────────────────────────────────────────────

export interface DnevnaAktivnost {
  vrsta: string;
  gjBroj: string | null;
  stabala: number;
  ha: number;
  km: number;
}

export async function getSedmicnaTabela(refDate?: Date): Promise<{
  radnici: { id: string; name: string }[];
  entries: Record<string, Record<number, DnevnaAktivnost[]>>;
  od: string;
  do_: string;
}> {
  const now = refDate ?? new Date();
  const day = now.getDay() || 7;
  const od = new Date(now);
  od.setDate(now.getDate() - day + 1);
  od.setHours(0, 0, 0, 0);
  const do_ = new Date(od);
  do_.setDate(od.getDate() + 6);
  do_.setHours(23, 59, 59, 999);

  const [unosiRaw, korisnaciRaw, odjeliRaw] = await Promise.all([
    queryUnosi( [
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
    ]),
    korisniciOpseg(),
    odjeliOpseg(),
  ]);

  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o]));
  const entries: Record<string, Record<number, DnevnaAktivnost[]>> = {};

  for (const u of unosiRaw) {
    const radnikId = u.inzinjerId as string;
    const datumStr = u.datum as string;
    const d = new Date(datumStr);
    const dow = d.getDay() || 7; // 1=Pon … 7=Ned

    if (!entries[radnikId]) entries[radnikId] = {};
    if (!entries[radnikId][dow]) entries[radnikId][dow] = [];

    const odjel = odMap[u.odjelId as string];
    const gjBroj = odjel ? `${odjel.gj} ${odjel.broj}` : null;

    entries[radnikId][dow].push({
      vrsta: u.vrsta as string,
      gjBroj,
      stabala: Number(u.brojStabala) || 0,
      ha: Number(u.hektari) || 0,
      km: Number(u.kilometri) || 0,
    });
  }

  const radnici = (korisnaciRaw as unknown as Korisnik[])
    .filter((k) => isReportWorker(k, !!entries[k.id]))
    .sort((a, b) => (a.fullName || a.ime).localeCompare(b.fullName || b.ime))
    .map((k) => ({ id: k.id, name: k.fullName || k.ime }));

  return { radnici, entries, od: localDateStr(od), do_: localDateStr(do_) };
}

/**
 * Svi projektanti i njihovi unosi u periodu; server-first jer šihter u cache-u ima samo svoje unose.
 * samoKorisnikId: pojedinac vidi samo svoj red — tuđi unosi se ne učitavaju.
 */
export async function getRadPoProjektantima(od: Date, do_: Date, samoKorisnikId?: string): Promise<{ korisnici: Korisnik[]; unosi: UnosRada[] }> {
  const [raw, usersRaw, odjeliRaw] = await Promise.all([
    samoKorisnikId ? queryUnosi(rasponDatuma(od, do_)) : queryColFresh('unosi', rasponDatuma(od, do_)),
    korisniciOpseg(),
    odjeliOpseg(),
  ]);
  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o as unknown as Odjel]));
  const unosi = (await normalizujProjektante(raw))
    .filter((u) => !samoKorisnikId || u.inzinjerId === samoKorisnikId)
    .map((u) => ({
      ...(u as unknown as UnosRada),
      odjel: odMap[u.odjelId as string],
    }));
  const saPodacima = new Set(unosi.map((u) => u.inzinjerId));
  const korisnici = (usersRaw as unknown as Korisnik[])
    .filter((k) => !samoKorisnikId || k.id === samoKorisnikId)
    .filter((k) => isReportWorker(k, saPodacima.has(k.id)))
    .sort((a, b) => (a.fullName || a.ime).localeCompare(b.fullName || b.ime, 'bs'));
  return { korisnici, unosi };
}

/**
 * Zbirovi po šumarijama za Šefa sektora: namjerno mimo aktivnog opsega (pregled svih šumarija odjednom).
 * Server-first, jer cache šihtera/projektanta ne sadrži tuđe unose.
 */
export async function getRadSvihSumarija(od: Date, do_: Date): Promise<RedSumarije[]> {
  if (!jeAdminSesija()) throw new Error('Pregled po šumarijama je dostupan samo administratoru');
  const [raw, korisnici, sumarije, inzinjeri] = await Promise.all([
    queryColFresh('unosi', rasponDatuma(od, do_)),
    getSviKorisnici(),
    getSumarije(),
    getAll('inzinjeri'),
  ]);
  // stariji unosi su vezani za inzinjeri.id — svodi se na korisnika
  const vlasnik = new Map<string, string>();
  for (const i of inzinjeri) if (i.korisnikId) vlasnik.set(i.id as string, i.korisnikId as string);
  const unosi = (raw as unknown as UnosZaZbir[]).map((u) => ({ ...u, inzinjerId: vlasnik.get(u.inzinjerId) ?? u.inzinjerId }));
  return agregirajPoSumarijama(unosi, korisnici, sumarije);
}

// ── Izvještaji ────────────────────────────────────────────────────────────────

export function getDateRange(period: 'sedmicno' | 'mjesecno' | 'godisnje', refDate?: Date): {
  od: Date;
  do_: Date;
} {
  const now = refDate ?? new Date();

  if (period === 'sedmicno') {
    const day = now.getDay() || 7;
    const od = new Date(now);
    od.setDate(now.getDate() - day + 1);
    od.setHours(0, 0, 0, 0);
    const do_ = new Date(od);
    do_.setDate(od.getDate() + 6);
    do_.setHours(23, 59, 59, 999);
    return { od, do_ };
  } else if (period === 'mjesecno') {
    const od = new Date(now.getFullYear(), now.getMonth(), 1);
    const do_ = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    do_.setHours(23, 59, 59, 999);
    return { od, do_ };
  } else {
    const od = new Date(now.getFullYear(), 0, 1);
    const do_ = new Date(now.getFullYear(), 11, 31);
    do_.setHours(23, 59, 59, 999);
    return { od, do_ };
  }
}

export async function getIzvjestaj(
  period: 'sedmicno' | 'mjesecno' | 'godisnje',
  tip: 'odjel' | 'inzinjer',
  refDate?: Date
) {
  const { od, do_ } = getDateRange(period, refDate);

  const [unosiRaw, odjeliRaw, korisnaciRaw, doKrajaRaw] = await Promise.all([
    queryUnosi( [
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
    ]),
    odjeliOpseg(),
    korisniciOpseg(),
    tip === 'odjel'
      ? queryUnosi( [where('datum', '<=', Timestamp.fromDate(do_))])
      : Promise.resolve([]),
  ]);

  if (tip === 'odjel') {
    const poOdjelu = (lista: readonly Record<string, unknown>[]) => {
      const m = new Map<string, RadUOdjelu[]>();
      for (const u of lista as unknown as RadUOdjelu[]) {
        if (!u.odjelId) continue;
        const l = m.get(u.odjelId);
        if (l) l.push(u); else m.set(u.odjelId, [u]);
      }
      return m;
    };
    const uPeriodu = poOdjelu(unosiRaw);
    const doKraja = poOdjelu(doKrajaRaw);

    const grouped: Record<string, { ha: number; stabala: number; km: number; count: number }> = {};
    for (const u of unosiRaw) {
      const key = u.odjelId as string;
      if (!grouped[key]) grouped[key] = { ha: 0, stabala: 0, km: 0, count: 0 };
      grouped[key].ha += Number(u.hektari) || 0;
      grouped[key].stabala += Number(u.brojStabala) || 0;
      grouped[key].km += Number(u.kilometri) || 0;
      grouped[key].count++;
    }

    const data = odjeliRaw
      .filter((o) => !!grouped[o.id as string])  // samo odjeli s aktivnošću u periodu
      .sort(cmpOdjel)
      .map((o) => {
        const g = grouped[o.id as string];
        const id = o.id as string;
        const { plan, povrsina, ha: kumulativno } = napredakPlana(o as unknown as Odjel, uPeriodu.get(id) ?? [], doKraja.get(id) ?? []);
        const preostalo = povrsina - kumulativno;
        const postotak = povrsina > 0 ? Math.round((kumulativno / povrsina) * 100) : 0;
        return {
          odjel: { id: o.id, gj: o.gj, broj: o.broj, povrsina },
          plan,
          ukupnoHektara: g.ha,
          kumulativnoHektara: kumulativno,
          ukupnoStabala: g.stabala,
          ukupnoKm: g.km,
          preostalo,
          postotak,
          brojUnosa: g.count,
        };
      });

    return { period, od: localDateStr(od), do_: localDateStr(do_), tip, data };
  } else {
    const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o]));
    const grouped: Record<string, {
      ha: number; stabala: number; km: number; count: number;
      godisnji: Set<string>; kancelarija: Set<string>; bolovanje: Set<string>;
      odjeliIds: Set<string>;
      terenDani: Set<string>;
      radniDani: Set<string>;
    }> = {};
    const emptyGroup = () => ({ ha: 0, stabala: 0, km: 0, count: 0, godisnji: new Set<string>(), kancelarija: new Set<string>(), bolovanje: new Set<string>(), odjeliIds: new Set<string>(), terenDani: new Set<string>(), radniDani: new Set<string>() });
    for (const u of unosiRaw) {
      const key = u.inzinjerId as string;
      if (!grouped[key]) grouped[key] = emptyGroup();
      const dan = (u.datum as string).slice(0, 10);
      grouped[key].ha += Number(u.hektari) || 0;
      grouped[key].stabala += Number(u.brojStabala) || 0;
      grouped[key].km += Number(u.kilometri) || 0;
      grouped[key].count++;
      if (u.odjelId) grouped[key].odjeliIds.add(u.odjelId as string);
      if (u.vrsta === 'GODISNJI') grouped[key].godisnji.add(dan);
      else if (u.vrsta === 'KANCELARIJA') grouped[key].kancelarija.add(dan);
      else if (u.vrsta === 'BOLOVANJE') grouped[key].bolovanje.add(dan);
      else if (u.vrsta === 'TEREN' || u.vrsta === 'DOZNAKA' || u.vrsta === 'VLAKA') grouped[key].terenDani.add(dan);
      // dan s terenom i kancelarijom je jedan radni dan, ne dva
      if (!ODSUSTVA.has(u.vrsta as VrstaRada)) grouped[key].radniDani.add(dan);
    }

    const workers = (korisnaciRaw as unknown as Korisnik[])
      .filter((k) => isReportWorker(k, !!grouped[k.id]))
      .sort((a, b) => (a.fullName || a.ime).localeCompare(b.fullName || b.ime));

    const data = workers.map((k) => {
        const g = grouped[k.id] || emptyGroup();
        // samo broj je dvosmislen: isti broj odjela postoji u više GJ
        const odjeli = Array.from(g.odjeliIds)
          .flatMap((id) => { const o = odMap[id] as unknown as Odjel | undefined; return o ? [o] : []; })
          .sort(cmpOdjel)
          .map((o) => `${o.gj}/${o.broj}`);
        return {
          inzinjer: {
            id: k.id,
            ime: k.fullName || k.ime,
            prezime: '',
            odjeli,
          },
          ukupnoHektara: g.ha,
          ukupnoStabala: g.stabala,
          ukupnoKm: g.km,
          danaGodisnji: g.godisnji.size,
          danaKancelarija: g.kancelarija.size,
          danaBolovanje: g.bolovanje.size,
          danaTeren: g.terenDani.size,
          danaRadnih: g.radniDani.size,
          brojUnosa: g.count,
        };
      });

    return { period, od: localDateStr(od), do_: localDateStr(do_), tip, data };
  }
}

// ── Period rada u odjelu ──────────────────────────────────────────────────────

export interface OdjelPeriodRada {
  odjelId: string;
  doznaka: { od: string; do_: string } | null;
  vlaka: { od: string; do_: string } | null;
}

export async function getUnosiOdjelPeriod(year?: number): Promise<OdjelPeriodRada[]> {
  const raw = await queryUnosi([]);
  const godina = year ? String(year) : null;
  const periodi: Record<string, { doznakaMin: string | null; doznakaMax: string | null; vlakaMin: string | null; vlakaMax: string | null }> = {};

  for (const u of raw) {
    const vrsta = u.vrsta as string;
    if (vrsta !== 'DOZNAKA' && vrsta !== 'VLAKA') continue;
    const odjelId = u.odjelId as string;
    if (!odjelId) continue;
    const datumStr = (u.datum as string).slice(0, 10);
    if (godina && !datumStr.startsWith(godina)) continue;
    if (!periodi[odjelId]) periodi[odjelId] = { doznakaMin: null, doznakaMax: null, vlakaMin: null, vlakaMax: null };
    const p = periodi[odjelId];
    if (vrsta === 'DOZNAKA') {
      if (!p.doznakaMin || datumStr < p.doznakaMin) p.doznakaMin = datumStr;
      if (!p.doznakaMax || datumStr > p.doznakaMax) p.doznakaMax = datumStr;
    } else {
      if (!p.vlakaMin || datumStr < p.vlakaMin) p.vlakaMin = datumStr;
      if (!p.vlakaMax || datumStr > p.vlakaMax) p.vlakaMax = datumStr;
    }
  }

  return Object.entries(periodi).map(([odjelId, p]) => ({
    odjelId,
    doznaka: p.doznakaMin ? { od: p.doznakaMin, do_: p.doznakaMax! } : null,
    vlaka: p.vlakaMin ? { od: p.vlakaMin, do_: p.vlakaMax! } : null,
  }));
}

export interface OdjelMjesecRezime {
  odjelId: string;
  gj: string;
  broj: string;
  ha: number;
  stabala: number;
  km: number;
  vrste: string[];
  /** Broj različitih datuma s unosom u odjelu */
  dani: number;
  /** Zadnji datum (YYYY-MM-DD) s unosom u odjelu u periodu */
  zadnjiRad: string;
}

export async function getRezimePoOdjelima(od: Date, do_: Date, ids?: readonly string[]): Promise<OdjelMjesecRezime[]> {
  const idSet = ids ? new Set(ids) : null;
  const [unosiRaw, odjeliRaw] = await Promise.all([
    queryUnosi(rasponDatuma(od, do_)),
    odjeliOpseg(),
  ]);

  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o as unknown as Odjel]));
  const acc: Record<string, { ha: number; stabala: number; km: number; vrste: Set<string>; dani: Set<string> }> = {};

  for (const u of unosiRaw) {
    if (idSet && !idSet.has(u.inzinjerId as string)) continue;
    const vrsta = u.vrsta as string;
    const odjelId = u.odjelId as string;
    if (!odjelId) continue;
    if (!acc[odjelId]) acc[odjelId] = { ha: 0, stabala: 0, km: 0, vrste: new Set(), dani: new Set() };
    const a = acc[odjelId];
    a.vrste.add(vrsta);
    a.dani.add((u.datum as string).slice(0, 10));
    if (vrsta === 'DOZNAKA') { a.ha += Number(u.hektari) || 0; a.stabala += Number(u.brojStabala) || 0; }
    else if (vrsta === 'VLAKA') a.km += Number(u.kilometri) || 0;
  }

  return Object.entries(acc)
    .map(([odjelId, a]) => {
      const o = odMap[odjelId];
      return {
        odjelId,
        gj: o?.gj ?? '—',
        broj: o?.broj ?? '—',
        ha: a.ha,
        stabala: a.stabala,
        km: a.km,
        vrste: [...a.vrste],
        dani: a.dani.size,
        zadnjiRad: [...a.dani].reduce((m, d) => (d > m ? d : m), ''),
      };
    })
    // zadnje rađeni odjeli prvi
    .sort((a, b) => b.zadnjiRad.localeCompare(a.zadnjiRad) || cmpOdjel(a, b));
}

// ── Statistika ────────────────────────────────────────────────────────────────

export interface PrisutnostRow {
  radnikId: string;
  ime: string;
  podaci: Record<number, { teren: number; kancelarija: number; godisnji: number; bolovanje: number }>;
}

export async function getStatistikaPrisutnosti(year: number): Promise<PrisutnostRow[]> {
  const od = new Date(year, 0, 1);
  const do_ = new Date(year, 11, 31, 23, 59, 59, 999);

  const [unosiRaw, korisnaciRaw] = await Promise.all([
    queryUnosi( [
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
    ]),
    korisniciOpseg(),
  ]);

  const acc: Record<string, Record<number, { teren: number; kancelarija: number; godisnji: number; bolovanje: number }>> = {};
  const seen = new Set<string>();
  // doznaka i vlaka su terenski dani — isto brojanje kao Izvještaji i Početna
  const KEY = { TEREN: 'teren', DOZNAKA: 'teren', VLAKA: 'teren', KANCELARIJA: 'kancelarija', GODISNJI: 'godisnji', BOLOVANJE: 'bolovanje' } as const;

  for (const u of unosiRaw) {
    const key = KEY[u.vrsta as keyof typeof KEY];
    const id = u.inzinjerId as string;
    if (!key || !id) continue;
    const dan = (u.datum as string).slice(0, 10);
    // isti dan i vrsta se broje jednom, i kad postoji više unosa
    const dedupe = `${id}|${key}|${dan}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const m = Number(dan.slice(5, 7));
    if (!acc[id]) acc[id] = {};
    if (!acc[id][m]) acc[id][m] = { teren: 0, kancelarija: 0, godisnji: 0, bolovanje: 0 };
    acc[id][m][key]++;
  }

  const workers = (korisnaciRaw as unknown as Korisnik[])
    .filter((k) => isReportWorker(k, !!acc[k.id]))
    .sort((a, b) => (a.fullName || a.ime).localeCompare(b.fullName || b.ime));

  return workers.map((k) => ({
    radnikId: k.id,
    ime: k.fullName || k.ime,
    podaci: acc[k.id] || {},
  }));
}

/** Projektant-dani: broj parova (projektant, datum) s doznakom odnosno vlakom — osnova za prosjeke po danu */
export interface RadniDani {
  dozDana: number;
  vlDana: number;
}

type UcinakAcc = { ha: number; stabala: number; km: number; doz: Set<string>; vl: Set<string> };
const noviUcinakAcc = (): UcinakAcc => ({ ha: 0, stabala: 0, km: 0, doz: new Set(), vl: new Set() });

function dodajUcinak(a: UcinakAcc, u: Record<string, unknown>) {
  const kljuc = `${u.inzinjerId}|${(u.datum as string).slice(0, 10)}`;
  if (u.vrsta === 'DOZNAKA') {
    a.ha += Number(u.hektari) || 0;
    a.stabala += Number(u.brojStabala) || 0;
    a.doz.add(kljuc);
  } else {
    a.km += Number(u.kilometri) || 0;
    a.vl.add(kljuc);
  }
}

const zatvoriUcinak = ({ ha, stabala, km, doz, vl }: UcinakAcc) => ({ ha, stabala, km, dozDana: doz.size, vlDana: vl.size });

export interface UcinakMjesec extends RadniDani {
  mjesec: number;
  ha: number;
  stabala: number;
  km: number;
}

export async function getStatistikaUcinka(year: number, inzinjerId?: string): Promise<UcinakMjesec[]> {
  const od = new Date(year, 0, 1);
  const do_ = new Date(year, 11, 31, 23, 59, 59, 999);

  const unosiRaw = await queryUnosi( [
    where('datum', '>=', Timestamp.fromDate(od)),
    where('datum', '<=', Timestamp.fromDate(do_)),
  ]);

  const acc = Array.from({ length: 13 }, noviUcinakAcc);

  for (const u of unosiRaw) {
    if (inzinjerId && u.inzinjerId !== inzinjerId) continue;
    const vrsta = u.vrsta as string;
    if (vrsta !== 'DOZNAKA' && vrsta !== 'VLAKA') continue;
    dodajUcinak(acc[Number((u.datum as string).slice(5, 7))], u);
  }

  return Array.from({ length: 12 }, (_, i) => ({ mjesec: i + 1, ...zatvoriUcinak(acc[i + 1]) }));
}

export interface OdjelStatistika extends RadniDani {
  odjelId: string;
  gj: string;
  broj: string;
  totalHa: number;
  totalStabala: number;
  totalKm: number;
  projektanti: ({ radnikId: string; ime: string; ha: number; stabala: number; km: number } & RadniDani)[];
}

/** `ukupno`: radni dani na poslu bez obzira na odjel — dan rada u dva odjela je jedan dan doznake */
export async function getStatistikaPoOdjelima(year: number, month?: number): Promise<{ odjeli: OdjelStatistika[]; ukupno: RadniDani }> {
  const od = month ? new Date(year, month - 1, 1) : new Date(year, 0, 1);
  const do_ = month ? new Date(year, month, 0, 23, 59, 59, 999) : new Date(year, 11, 31, 23, 59, 59, 999);

  const [unosiRaw, odjeliRaw, korisnaciRaw] = await Promise.all([
    queryUnosi( [
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
    ]),
    odjeliOpseg(),
    korisniciOpseg(),
  ]);

  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o as unknown as Odjel]));
  const korMap = Object.fromEntries(
    (korisnaciRaw as unknown as Korisnik[]).map((k) => [k.id, k.fullName || k.ime])
  );

  // odjel → projektant → stats
  const acc: Record<string, Record<string, UcinakAcc>> = {};
  const sve = noviUcinakAcc();

  for (const u of unosiRaw) {
    const vrsta = u.vrsta as string;
    if (vrsta !== 'DOZNAKA' && vrsta !== 'VLAKA') continue;
    const odjelId = u.odjelId as string;
    const radnikId = u.inzinjerId as string;
    if (!odjelId || !radnikId) continue;
    acc[odjelId] ??= {};
    dodajUcinak((acc[odjelId][radnikId] ??= noviUcinakAcc()), u);
    dodajUcinak(sve, u);
  }

  const odjeli = Object.entries(acc)
    .map(([odjelId, radnici]) => {
      const o = odMap[odjelId];
      const projektanti = Object.entries(radnici)
        .map(([radnikId, s]) => ({ radnikId, ime: korMap[radnikId] ?? radnikId, ...zatvoriUcinak(s) }))
        .sort((a, b) => b.ha - a.ha);
      return {
        odjelId,
        gj: o?.gj ?? '—',
        broj: o?.broj ?? '—',
        totalHa: projektanti.reduce((s, p) => s + p.ha, 0),
        totalStabala: projektanti.reduce((s, p) => s + p.stabala, 0),
        totalKm: projektanti.reduce((s, p) => s + p.km, 0),
        dozDana: projektanti.reduce((s, p) => s + p.dozDana, 0),
        vlDana: projektanti.reduce((s, p) => s + p.vlDana, 0),
        projektanti,
      };
    })
    .sort(cmpOdjel);
  return { odjeli, ukupno: { dozDana: sve.doz.size, vlDana: sve.vl.size } };
}

export interface UporedbaRed extends RadniDani {
  radnikId: string;
  ime: string;
  ha: number;
  stabala: number;
  km: number;
}

export async function getUporedbaUcinka(year: number, month?: number): Promise<UporedbaRed[]> {
  const od = month ? new Date(year, month - 1, 1) : new Date(year, 0, 1);
  const do_ = month ? new Date(year, month, 0, 23, 59, 59, 999) : new Date(year, 11, 31, 23, 59, 59, 999);

  const [unosiRaw, korisnaciRaw] = await Promise.all([
    queryUnosi( [
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
    ]),
    korisniciOpseg(),
  ]);

  const acc: Record<string, UcinakAcc> = {};

  for (const u of unosiRaw) {
    const vrsta = u.vrsta as string;
    if (vrsta !== 'DOZNAKA' && vrsta !== 'VLAKA') continue;
    const id = u.inzinjerId as string;
    if (!id) continue;
    dodajUcinak((acc[id] ??= noviUcinakAcc()), u);
  }

  const workers = (korisnaciRaw as unknown as Korisnik[])
    .filter((k) => isReportWorker(k, !!acc[k.id]))
    .sort((a, b) => (acc[b.id]?.ha ?? 0) - (acc[a.id]?.ha ?? 0));

  return workers.map((k) => ({
    radnikId: k.id,
    ime: k.fullName || k.ime,
    ...zatvoriUcinak(acc[k.id] ?? noviUcinakAcc()),
  }));
}

// ── Detaljan pregled po odjelima ──────────────────────────────────────────────

export interface DetaljanOdjelRed {
  odjelId: string;
  gj: string;
  broj: string;
  povrsina: number | null;
  totalHa: number;
  totalStabala: number;
  totalKm: number;
  doznakaOd: string | null;
  doznakaDo: string | null;
  doznakaRadnihDana: number;
  vlakaOd: string | null;
  vlakaDo: string | null;
  vlakaRadnihDana: number;
  projektanti: { radnikId: string; ime: string; ha: number; stabala: number; km: number; dozDana: number; vlaDana: number }[];
}

export async function getDetaljanPregledPoOdjelima(year: number): Promise<DetaljanOdjelRed[]> {
  const od = new Date(year, 0, 1);
  const do_ = new Date(year, 11, 31, 23, 59, 59, 999);

  const [unosiRaw, odjeliRaw, korisnaciRaw] = await Promise.all([
    queryUnosi([
      where('datum', '>=', Timestamp.fromDate(od)),
      where('datum', '<=', Timestamp.fromDate(do_)),
    ]),
    odjeliOpseg(),
    korisniciOpseg(),
  ]);

  const odMap = Object.fromEntries(odjeliRaw.map((o) => [o.id as string, o as unknown as Odjel]));
  const korMap = Object.fromEntries(
    (korisnaciRaw as unknown as Korisnik[]).map((k) => [k.id, k.fullName || k.ime])
  );

  type OdjelAcc = {
    doz: { dates: Set<string>; ha: number; stabala: number };
    vla: { dates: Set<string>; km: number };
    projektanti: Record<string, { ha: number; stabala: number; km: number; dozDani: Set<string>; vlaDani: Set<string> }>;
  };
  const acc: Record<string, OdjelAcc> = {};

  for (const u of unosiRaw) {
    const vrsta = u.vrsta as string;
    if (vrsta !== 'DOZNAKA' && vrsta !== 'VLAKA') continue;
    const odjelId = u.odjelId as string;
    const radnikId = u.inzinjerId as string;
    if (!odjelId || !radnikId) continue;
    const datum = (u.datum as string).slice(0, 10);
    if (!acc[odjelId]) acc[odjelId] = {
      doz: { dates: new Set(), ha: 0, stabala: 0 },
      vla: { dates: new Set(), km: 0 },
      projektanti: {},
    };
    const a = acc[odjelId];
    if (!a.projektanti[radnikId]) a.projektanti[radnikId] = { ha: 0, stabala: 0, km: 0, dozDani: new Set(), vlaDani: new Set() };
    const p = a.projektanti[radnikId];
    if (vrsta === 'DOZNAKA') {
      a.doz.dates.add(datum);
      a.doz.ha += Number(u.hektari) || 0;
      a.doz.stabala += Number(u.brojStabala) || 0;
      p.dozDani.add(datum);
      p.ha += Number(u.hektari) || 0;
      p.stabala += Number(u.brojStabala) || 0;
    } else {
      a.vla.dates.add(datum);
      a.vla.km += Number(u.kilometri) || 0;
      p.vlaDani.add(datum);
      p.km += Number(u.kilometri) || 0;
    }
  }

  const minMax = (s: Set<string>) => { const a = [...s].sort(); return { min: a[0] ?? null, max: a[a.length - 1] ?? null, size: a.length }; };

  return Object.entries(acc)
    .map(([odjelId, a]) => {
      const o = odMap[odjelId];
      const doz = minMax(a.doz.dates);
      const vla = minMax(a.vla.dates);
      const projektanti = Object.entries(a.projektanti)
        .map(([radnikId, p]) => ({
          radnikId,
          ime: korMap[radnikId] ?? radnikId,
          ha: p.ha,
          stabala: p.stabala,
          km: p.km,
          dozDana: p.dozDani.size,
          vlaDana: p.vlaDani.size,
        }))
        .sort((x, y) => y.ha - x.ha || y.km - x.km);
      return {
        odjelId,
        gj: o?.gj ?? '—',
        broj: o?.broj ?? '—',
        povrsina: (o as unknown as Record<string, unknown>)?.povrsina as number ?? null,
        totalHa: a.doz.ha,
        totalStabala: a.doz.stabala,
        totalKm: a.vla.km,
        doznakaOd: doz.min,
        doznakaDo: doz.max,
        doznakaRadnihDana: doz.size,
        vlakaOd: vla.min,
        vlakaDo: vla.max,
        vlakaRadnihDana: vla.size,
        projektanti,
      };
    })
    .sort(cmpOdjel);
}

// ── Pomoćni radnici ───────────────────────────────────────────────────────────

export async function getPomocniRadnici(): Promise<PomocniRadnik[]> {
  const raw = uOpsegu(await getAllFresh('pomocniRadnici'));
  return (raw as unknown as PomocniRadnik[])
    .sort((a, b) => (a.prezime + a.ime).localeCompare(b.prezime + b.ime));
}

export async function createPomocniRadnik(
  data: Pick<PomocniRadnik, 'ime' | 'prezime'> & { aktivan?: boolean; projektantId?: string | null; sofer?: boolean }
): Promise<PomocniRadnik> {
  const sumarijaId = aktivniOpseg();
  const raw = await create('pomocniRadnici', { ...data, aktivan: data.aktivan ?? true, ...(sumarijaId && { sumarijaId }) } as Record<string, unknown>);
  return raw as unknown as PomocniRadnik;
}

export async function updatePomocniRadnik(
  id: string,
  data: Partial<Pick<PomocniRadnik, 'ime' | 'prezime' | 'aktivan' | 'projektantId' | 'sofer'>>
): Promise<void> {
  await update('pomocniRadnici', id, data as Record<string, unknown>);
}

/** Sve šihte pomoćnih radnika za mjesec, ključ = radnikId */
export async function getSihteZaMjesec(
  godina: number, mjesec: number
): Promise<Record<string, Record<string, VrstaPomocnog>>> {
  const raw = await queryColFresh('sihtaPomocnih', [where('godina', '==', godina), where('mjesec', '==', mjesec)]);
  return Object.fromEntries(
    raw.map((s) => [s.radnikId as string, (s.dani as Record<string, VrstaPomocnog> | undefined) ?? {}])
  );
}

/**
 * Upisuje samo promijenjene dane (null = obriši dan). Cijela mapa bi prepisala dane koje je
 * u međuvremenu upisao drugi uređaj, ili cijeli mjesec kad lokalno učitavanje nije uspjelo.
 */
export async function upisiDaneSihte(
  radnikId: string, godina: number, mjesec: number, izmjene: Readonly<Record<string, VrstaPomocnog | null>>
): Promise<void> {
  await provjeriOtkljucano(`${godina}-${String(mjesec).padStart(2, '0')}-01`);
  const dani = Object.fromEntries(Object.entries(izmjene).map(([dan, v]) => [dan, v ?? deleteField()]));
  await setDocById('sihtaPomocnih', `${radnikId}_${godina}_${mjesec}`, { radnikId, godina, mjesec, dani }, { merge: true });
}
