"use client";
import { jeProjektant } from "@/lib/sumarija";
import { useEffect, useState } from "react";
import { SortTh, sortiraj, type SortStanje } from "@/components/SortTh";
import { getOdjeli, createOdjel, updateOdjel, updateOdjelGodina, arhivirajOdjel, getKorisnici, postaviProjektanta } from "@/lib/db";
import { godinaSjece, izmijeniGodinu, jeUPlanu, jeZaPrenos, odjelZaGodinu, projektantOdjela, staraRjesenja, type StanjeOdjela } from "@/lib/plan-sjece";
import { porukaGreske } from "@/lib/zakljucavanje";
import { useGodinaPlana } from "@/context/GodinaPlanaContext";
import { VanPlana } from "@/components/plan/VanPlana";
import { ZalijepiOdjele } from "@/components/plan/ZalijepiOdjele";
import { PrenosNezavrsenih } from "@/components/plan/PrenosNezavrsenih";
import { kljucOdjela } from "@/lib/uvoz-plana";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import type { Korisnik, Odjel, OdjelGodina } from "@/lib/types";
import { ConfirmModal } from "@/components/ConfirmModal";
import { parseDecimal, cmpOdjel, fmtDate, fmtDateShort, localDateStr, fmtFiksno } from "@/lib/format";

type SortKljuc = "broj" | "povrsina" | "projektant" | "doznaka" | "vlake" | "zadnji" | "proj" | "unosi";

type OdjelRed = Odjel & StanjeOdjela;

type Nacin = "jedan" | "grupno" | "excel" | "prenos";
type BulkRow = { broj: string; povrsina: string };

type StatusFilter = "svi" | "aktivni" | "neodradjeni" | "odradjeni" | "bezDoznake" | "bezVlaka";

const jeOdradjen = (o: OdjelRed) => o.doznaceno && o.vlakeProjektovane;

const AKTIVAN_DANA = 30;
const BEZ_PROJEKTANTA = "__bez__";

function daniOd(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  const [ty, tm, td] = localDateStr().split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86_400_000);
}

const jeAktivan = (o: Odjel) => !!o.zadnjiRad && daniOd(o.zadnjiRad) <= AKTIVAN_DANA;

function zadnjiRadLabel(iso?: string): string {
  if (!iso) return "–";
  const n = daniOd(iso);
  if (n <= 0) return "danas";
  if (n === 1) return "jučer";
  if (n < 7) return `prije ${n} d.`;
  return iso.slice(0, 4) === localDateStr().slice(0, 4) ? fmtDateShort(iso) : fmtDate(iso);
}

/** Zadnje rađeni prvi; odjeli bez unosa na kraj, po broju */
const cmpPoAktivnosti = (a: Odjel, b: Odjel) =>
  (b.zadnjiRad ?? "").localeCompare(a.zadnjiRad ?? "") || cmpOdjel(a, b);

const FILTERI: { id: StatusFilter; label: string; test: (o: OdjelRed) => boolean }[] = [
  { id: "svi", label: "Svi", test: () => true },
  { id: "aktivni", label: `Aktivni (${AKTIVAN_DANA} d.)`, test: jeAktivan },
  { id: "neodradjeni", label: "Neodrađeni", test: (o) => !jeOdradjen(o) },
  { id: "odradjeni", label: "Odrađeni", test: jeOdradjen },
  { id: "bezDoznake", label: "Bez doznake", test: (o) => !o.doznaceno },
  { id: "bezVlaka", label: "Bez vlake", test: (o) => !o.vlakeProjektovane },
];

function StatusToggle({
  active, spinning, zakljucan, activeClass, inactiveClass, onClick,
}: {
  active: boolean;
  spinning: boolean;
  zakljucan: boolean;
  activeClass: string;
  inactiveClass: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={spinning || zakljucan}
      title={zakljucan ? "Plan je zaključan" : active ? "Označeno — klikni za uklanjanje" : "Nije urađeno — klikni za označavanje"}
      className={`inline-flex items-center justify-center w-7 h-7 rounded-full border transition-colors disabled:opacity-60 ${active ? activeClass : inactiveClass}`}
    >
      {spinning ? (
        <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
        </svg>
      ) : active ? (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
          <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-3 h-3 fill-current">
          <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
        </svg>
      )}
    </button>
  );
}

export default function OdjeliPage() {
  const { session, loading: authLoading, sumarijaId } = useAuth();
  const bezSumarije = "Izaberi šumariju u zaglavlju prije dodavanja odjela.";
  const router = useRouter();
  const [sviOdjeli, setSviOdjeli] = useState<Odjel[]>([]);
  const [showArhiva, setShowArhiva] = useState(false);
  const [filter, setFilter] = useState<StatusFilter>("svi");
  // "" = svi, BEZ_PROJEKTANTA = bez rješenja, inače ID projektanta
  const [projektantFilter, setProjektantFilter] = useState("");

  // Pojedinačni unos / edit
  const [form, setForm] = useState({ gj: "", broj: "", povrsina: "" });
  const [editId, setEditId] = useState<string | null>(null);

  // Grupni unos
  const [nacin, setNacin] = useState<Nacin>("jedan");
  const [bulkGj, setBulkGj] = useState("");
  const [bulkRows, setBulkRows] = useState<BulkRow[]>([
    { broj: "", povrsina: "" },
    { broj: "", povrsina: "" },
  ]);

  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null); // "<odjelId>-doz" | "<odjelId>-vlak"
  const [confirmState, setConfirmState] = useState<{ msg: string; okLabel?: string; okColor?: "red" | "amber"; onOk: () => void } | null>(null);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [dodajeUPlan, setDodajeUPlan] = useState(false);
  const { godina, tekuca, brava, odjelZakljucan } = useGodinaPlana();
  const zakljucano = !!brava(godina);
  const sjeca = godinaSjece(godina);
  const [korisnici, setKorisnici] = useState<Korisnik[]>([]);
  const [rjesenjeSaving, setRjesenjeSaving] = useState<string | null>(null);
  // klik na zaglavlje sortira odjele unutar svake GJ; bez izbora ostaje redoslijed po aktivnosti
  const [sort, setSort] = useState<SortStanje<SortKljuc>>(null);

  useEffect(() => {
    if (!authLoading && !session) router.replace("/login/");
    if (!authLoading && session?.role !== "admin") router.replace("/");
  }, [session, authLoading]);

  async function load() {
    try {
      const [od, ks] = await Promise.all([getOdjeli({ ukljuciArhivirane: true, saBrojem: true }), getKorisnici({ ukljuciArhivirane: true })]);
      setSviOdjeli(od);
      setKorisnici(ks);
    } catch {
      setErr("Greška pri učitavanju odjela. Provjeri internet i osvježi stranicu.");
    }
  }

  useEffect(() => { load(); }, []);

  if (authLoading || !session) return null;

  const projektanti = korisnici.filter((k) => jeProjektant(k) && !k.arhiviran);
  const imeKorisnika = (k: Korisnik) => k.fullName || k.ime;
  // rješenje za izvedbeni projekat: jedan projektant po odjelu i godini
  const stara = staraRjesenja(korisnici);
  const korisnikPoId = new Map(korisnici.map((k) => [k.id, k]));
  const vlasnikRjesenja = new Map<string, Korisnik>();
  for (const o of sviOdjeli) {
    const k = korisnikPoId.get(projektantOdjela(o, godina, stara) ?? "");
    if (k) vlasnikRjesenja.set(o.id, k);
  }

  const primijeni = (id: string, izmjena: OdjelGodina) =>
    setSviOdjeli((prev) => prev.map((x) => (x.id === id ? izmijeniGodinu(x, godina, izmjena) : x)));

  // Transakcija ide na server i ne osvježava lokalni cache odmah, pa se izbor primijeni lokalno
  async function snimiRjesenje(o: Odjel, korisnikId: string | null) {
    const prije = projektantOdjela(o, godina, stara);
    primijeni(o.id, { projektantId: korisnikId });
    setRjesenjeSaving(o.id);
    try {
      await postaviProjektanta(o.id, godina, korisnikId);
    } catch (e) {
      primijeni(o.id, { projektantId: prije });
      setErr(porukaGreske(e, "Greška pri snimanju projektanta odjela. Provjeri internet i pokušaj ponovo."));
    } finally {
      setRjesenjeSaving(null);
    }
  }

  function promijeniRjesenje(o: Odjel, korisnikId: string) {
    const novi = projektanti.find((k) => k.id === korisnikId) ?? null;
    const stari = vlasnikRjesenja.get(o.id);
    if (!stari) { snimiRjesenje(o, novi?.id ?? null); return; }
    setConfirmState({
      msg: novi
        ? `Sječa ${sjeca}: rješenje za odjel ${o.gj} / ${o.broj} prelazi s ${imeKorisnika(stari)} na ${imeKorisnika(novi)}?`
        : `Ukloniti ${imeKorisnika(stari)} kao projektanta odjela ${o.gj} / ${o.broj} za sječu ${sjeca}?`,
      okLabel: novi ? "Prebaci" : "Ukloni",
      okColor: "amber",
      onOk: () => { setConfirmState(null); snimiRjesenje(o, novi?.id ?? null); },
    });
  }

  // arhivirani odjel ostaje vidljiv u planovima prošlih godina
  const odjeli: OdjelRed[] = sviOdjeli
    .filter((o) => jeUPlanu(o, godina, tekuca) && (!o.arhiviran || godina < tekuca))
    .map((o) => ({ ...o, ...odjelZaGodinu(o, godina) }));
  const zaPrenos = sviOdjeli.filter((o) => jeZaPrenos(o, godina, tekuca)).sort(cmpOdjel);
  // prelazak na godinu bez nezavršenih vraća na obični unos
  const prikaz: Nacin = nacin === "prenos" && zaPrenos.length === 0 ? "jedan" : nacin;
  const vanPlana = sviOdjeli.filter((o) => !o.arhiviran && !jeUPlanu(o, godina, tekuca)).sort(cmpOdjel);
  const arhivirani = sviOdjeli.filter((o) => o.arhiviran);
  const odjeliProjektanta = !projektantFilter
    ? odjeli
    : odjeli.filter((o) => projektantFilter === BEZ_PROJEKTANTA ? !vlasnikRjesenja.has(o.id) : vlasnikRjesenja.get(o.id)?.id === projektantFilter);
  const prikazani = odjeliProjektanta.filter(FILTERI.find((f) => f.id === filter)!.test);
  const izabraniProjektant = korisnici.find((k) => k.id === projektantFilter);

  // isti odjel dva puta bi raspolovio unose i izvještaje; arhiva se računa (može se vratiti)
  const nadji = (gj: string, broj: string, exceptId?: string | null) =>
    sviOdjeli.find((o) => o.id !== exceptId && kljucOdjela(o.gj, o.broj) === kljucOdjela(gj, broj));
  function duplikatPoruka(gj: string, broj: string, exceptId?: string | null): string | null {
    const d = nadji(gj, broj, exceptId);
    if (!d) return null;
    return `Odjel ${d.gj} / ${d.broj} ${d.arhiviran ? "je u arhivi — prvo ga vrati iz arhive" : "već postoji"}.`;
  }
  /** Postojeći odjel koji još nije u ovom planu: umjesto greške se samo doda u plan */
  function zaDodatiUPlan(gj: string, broj: string): Odjel | null {
    const d = nadji(gj, broj);
    return d && vanPlana.includes(d) ? d : null;
  }

  async function dodajUPlan(ids: readonly string[]): Promise<boolean> {
    setErr("");
    setInfo("");
    setDodajeUPlan(true);
    try {
      await Promise.all(ids.map((id) => updateOdjelGodina(id, godina, { uPlanu: true })));
      setInfo(`U plan za sječu ${sjeca} dodano odjela: ${ids.length}.`);
      return true;
    } catch {
      setErr("Greška pri dodavanju u plan — provjeri listu i pokušaj ponovo.");
      return false;
    } finally {
      setDodajeUPlan(false);
      await load();
    }
  }

  function ukloniIzPlana(o: Odjel) {
    setConfirmState({
      msg: `Ukloniti odjel ${o.gj} / ${o.broj} iz plana za sječu ${sjeca}? Unosi i druge godine ostaju, a odjel možeš ponovo dodati.`,
      okLabel: "Ukloni",
      okColor: "amber",
      onOk: async () => {
        setConfirmState(null);
        try { await updateOdjelGodina(o.id, godina, { uPlanu: false }); } catch (e) { setErr(porukaGreske(e, "Greška pri uklanjanju iz plana.")); }
        load();
      },
    });
  }

  function validPovrsina(raw: string): number | null {
    const n = parseDecimal(raw);
    if (n === null || Number.isNaN(n)) { setErr("Neispravna površina (npr. 12,5)."); return null; }
    setErr("");
    return n;
  }

  /** Površina koja važi samo za ovaj plan mijenja se u planu, inače na odjelu */
  async function snimiIzmjenu(id: string, gj: string, broj: string, povrsina: number) {
    const samoUPlanu = sviOdjeli.find((o) => o.id === id)?.poGodini?.[godina]?.povrsina !== undefined;
    await updateOdjel(id, { gj, broj, ...(!samoUPlanu && { povrsina }) });
    if (samoUPlanu) await updateOdjelGodina(id, godina, { povrsina });
  }

  async function snimljenaLista(poruka: string) {
    setErr("");
    setInfo(poruka);
    await load();
  }

  // ── Pojedinačni submit ─────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editId && sumarijaId === null) { setErr(bezSumarije); return; }
    const povrsina = validPovrsina(form.povrsina);
    if (povrsina === null) return;
    setInfo("");
    const postojeci = editId ? null : zaDodatiUPlan(form.gj, form.broj);
    const dup = postojeci ? null : duplikatPoruka(form.gj, form.broj, editId);
    if (dup) { setErr(dup); return; }
    setLoading(true);
    try {
      const data = { gj: form.gj.trim(), broj: form.broj.trim(), povrsina };
      if (editId) await snimiIzmjenu(editId, data.gj, data.broj, povrsina);
      else if (postojeci) {
        await updateOdjelGodina(postojeci.id, godina, { uPlanu: true });
        setInfo(`Odjel ${postojeci.gj} / ${postojeci.broj} već postoji, pa je samo dodan u plan (površina ostaje ${fmtFiksno(Number(postojeci.povrsina) || 0, 2)} ha).`);
      } else await createOdjel(data, godina);
      setForm({ gj: "", broj: "", povrsina: "" });
      setEditId(null);
    } catch {
      setErr("Greška pri snimanju odjela. Pokušaj ponovo.");
    } finally {
      setLoading(false);
      load();
    }
  }

  // ── Grupni submit ──────────────────────────────────────────────────────────
  async function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (sumarijaId === null) { setErr(bezSumarije); return; }
    if (!bulkGj.trim()) return;
    const valid = bulkRows.filter((r) => r.broj.trim() && r.povrsina.trim());
    if (!valid.length) return;
    const parsed = valid.map((r) => ({ broj: r.broj.trim(), povrsina: parseDecimal(r.povrsina) }));
    const bad = parsed.find((r) => r.povrsina === null || Number.isNaN(r.povrsina));
    if (bad) { setErr(`Neispravna površina za odjel ${bad.broj}.`); return; }
    const uListi = new Set<string>();
    for (const r of parsed) {
      const k = kljucOdjela(bulkGj, r.broj);
      if (uListi.has(k)) { setErr(`Odjel ${r.broj} je dva puta u listi.`); return; }
      uListi.add(k);
      const dup = zaDodatiUPlan(bulkGj, r.broj) ? null : duplikatPoruka(bulkGj, r.broj);
      if (dup) { setErr(dup); return; }
    }
    setErr("");
    setInfo("");
    setLoading(true);
    try {
      const postojeci = parsed.map((r) => zaDodatiUPlan(bulkGj, r.broj));
      await Promise.all(parsed.map((r, i) => {
        const o = postojeci[i];
        return o
          ? updateOdjelGodina(o.id, godina, { uPlanu: true })
          : createOdjel({ gj: bulkGj.trim(), broj: r.broj, povrsina: r.povrsina as number }, godina);
      }));
      const vec = postojeci.filter((o) => o !== null);
      if (vec.length) setInfo(`Već postoje, pa su samo dodani u plan (površina nije mijenjana): ${vec.map((o) => o.broj).join(", ")}.`);
      setBulkGj("");
      setBulkRows([{ broj: "", povrsina: "" }, { broj: "", povrsina: "" }]);
    } catch {
      setErr("Greška pri snimanju — provjeri listu, dio odjela možda nije sačuvan.");
    } finally {
      setLoading(false);
      load();
    }
  }

  function updateBulkRow(idx: number, field: keyof BulkRow, val: string) {
    setBulkRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: val } : r)));
  }

  function addBulkRow() {
    setBulkRows((prev) => [...prev, { broj: "", povrsina: "" }]);
  }

  function removeBulkRow(idx: number) {
    setBulkRows((prev) => prev.filter((_, i) => i !== idx));
  }

  function startEdit(o: Odjel) {
    setNacin("jedan");
    setEditId(o.id);
    setForm({ gj: o.gj, broj: o.broj, povrsina: String(o.povrsina) });
  }

  function cancelEdit() {
    setEditId(null);
    setForm({ gj: "", broj: "", povrsina: "" });
  }

  async function saveInlineEdit() {
    if (!editId) return;
    const povrsina = validPovrsina(form.povrsina);
    if (povrsina === null) return;
    const dup = duplikatPoruka(form.gj, form.broj, editId);
    if (dup) { setErr(dup); return; }
    setLoading(true);
    try {
      await snimiIzmjenu(editId, form.gj.trim(), form.broj.trim(), povrsina);
      setEditId(null);
      setForm({ gj: "", broj: "", povrsina: "" });
    } catch {
      setErr("Greška pri snimanju odjela. Pokušaj ponovo.");
    } finally {
      setLoading(false);
      load();
    }
  }

  function switchMode(n: Nacin) {
    setNacin(n);
    setErr("");
    setEditId(null);
    setForm({ gj: "", broj: "", povrsina: "" });
  }

  async function toggleStatus(o: OdjelRed, field: "doznaceno" | "vlakeProjektovane") {
    const key = `${o.id}-${field === "doznaceno" ? "doz" : "vlak"}`;
    if (toggling === key) return;
    const newVal = !o[field];
    primijeni(o.id, { [field]: newVal });
    setToggling(key);
    try {
      await updateOdjelGodina(o.id, godina, { [field]: newVal });
    } catch (e) {
      primijeni(o.id, { [field]: !newVal });
      setErr(porukaGreske(e, "Greška pri snimanju statusa odjela."));
    } finally {
      setToggling(null);
    }
  }

  function handleArhiviraj(o: Odjel) {
    setConfirmState({
      msg: `Arhivirati odjel ${o.gj} / ${o.broj}? Više se neće nuditi u unosima, a unosi i izvještaji ostaju sačuvani. Odjel možeš vratiti iz arhive.`,
      okLabel: "Arhiviraj",
      okColor: "amber",
      onOk: async () => {
        setConfirmState(null);
        try { await arhivirajOdjel(o.id, true); } catch { setErr("Greška pri arhiviranju odjela."); }
        load();
      },
    });
  }

  async function vratiIzArhive(o: Odjel) {
    try { await arhivirajOdjel(o.id, false); } catch { setErr("Greška pri vraćanju odjela."); }
    load();
  }

  const validBulkCount = bulkRows.filter((r) => r.broj.trim() && r.povrsina.trim()).length;

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Odjeli za sječu {sjeca}</h1>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">Doznaka se radi u {godina}. Status i projektant vrijede samo za ovaj plan.</p>
        </div>
        <button type="button" onClick={() => window.print()}
          className="print:hidden px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
          Štampaj
        </button>
      </div>

      {err && (
        <div className="mb-4 rounded-lg px-4 py-2.5 text-sm border bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
          {err}
        </div>
      )}

      {info && (
        <div role="status" className="mb-4 rounded-lg px-4 py-2.5 text-sm border bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-800 dark:text-green-200">
          {info}
        </div>
      )}

      {/* Mode toggle (samo kad nije edit) */}
      {!editId && !zakljucano && (
        <div role="group" aria-label="Način dodavanja odjela" className="flex flex-wrap gap-2 mb-4 print:hidden">
          {([
            ["jedan", "Pojedinačno"],
            ["grupno", "Grupni unos (više odjela)"],
            ["excel", "Zalijepi iz Excela"],
            ...(zaPrenos.length ? [["prenos", `Nezavršeni iz ${sjeca - 1} (${zaPrenos.length})`] as const] : []),
          ] as const).map(([n, naziv]) => (
            <button key={n} type="button" aria-pressed={prikaz === n} onClick={() => switchMode(n)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                prikaz === n ? "bg-green-700 text-white" : "bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700"
              }`}>
              {naziv}
            </button>
          ))}
        </div>
      )}

      {!zakljucano && prikaz === "excel" && (sumarijaId === null
        ? <p className="mb-6 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 px-4 py-6 text-sm text-gray-600 dark:text-gray-300">{bezSumarije}</p>
        : <ZalijepiOdjele key={`excel-${godina}`} odjeli={sviOdjeli} projektanti={projektanti} godina={godina} onSnimljeno={snimljenaLista} />)}
      {!zakljucano && prikaz === "prenos" && (
        <PrenosNezavrsenih key={`prenos-${godina}`} odjeli={zaPrenos} projektanti={projektanti} stara={stara} godina={godina} onSnimljeno={snimljenaLista} />
      )}

      {/* ── Pojedinačna forma ─────────────────────────────────────────────── */}
      {!zakljucano && prikaz === "jedan" && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-5 mb-6 grid grid-cols-1 sm:grid-cols-4 gap-3 print:hidden"
        >
          <div>
            <label htmlFor="odjel-gj" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Gospodarska jedinica</label>
            <input
              id="odjel-gj"
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              value={form.gj}
              onChange={(e) => setForm({ ...form, gj: e.target.value })}
              required
            />
          </div>
          <div>
            <label htmlFor="odjel-broj" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Broj odjela</label>
            <input
              id="odjel-broj"
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              value={form.broj}
              onChange={(e) => setForm({ ...form, broj: e.target.value })}
              required
            />
          </div>
          <div>
            <label htmlFor="odjel-povrsina" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Površina (ha)</label>
            <input
              id="odjel-povrsina"
              type="text"
              inputMode="decimal"
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              value={form.povrsina}
              onChange={(e) => setForm({ ...form, povrsina: e.target.value })}
              required
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              disabled={loading}
              className="bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-800 disabled:opacity-50"
            >
              {editId ? "Ažuriraj" : "Dodaj"}
            </button>
            {editId && (
              <button
                type="button"
                onClick={cancelEdit}
                className="border border-gray-300 dark:border-gray-600 px-4 py-2 rounded-lg text-sm text-gray-700 dark:text-gray-300"
              >
                Odustani
              </button>
            )}
          </div>
        </form>
      )}

      {/* ── Grupna forma ──────────────────────────────────────────────────── */}
      {!zakljucano && prikaz === "grupno" && (
        <form
          onSubmit={handleBulkSubmit}
          className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-5 mb-6 space-y-4 print:hidden"
        >
          <div className="max-w-xs">
            <label htmlFor="odjel-bulk-gj" className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">
              Gospodarska jedinica (zajednička za sve)
            </label>
            <input
              id="odjel-bulk-gj"
              className="w-full border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              value={bulkGj}
              onChange={(e) => setBulkGj(e.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_1fr_32px] gap-2 text-xs font-medium text-gray-600 dark:text-gray-400 px-1">
              <span>Broj odjela</span>
              <span>Površina (ha)</span>
              <span />
            </div>

            {bulkRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_1fr_32px] gap-2 items-center">
                <input
                  aria-label={`Broj odjela, red ${idx + 1}`}
                  className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  value={row.broj}
                  onChange={(e) => updateBulkRow(idx, "broj", e.target.value)}
                  placeholder=""
                />
                <input
                  aria-label={`Površina (ha), red ${idx + 1}`}
                  type="text"
                  inputMode="decimal"
                  className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
                  value={row.povrsina}
                  onChange={(e) => updateBulkRow(idx, "povrsina", e.target.value)}
                  placeholder=""
                />
                <button
                  type="button"
                  onClick={() => removeBulkRow(idx)}
                  disabled={bulkRows.length <= 1}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-30 transition-colors"
                  title="Ukloni red"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                    <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={addBulkRow}
              className="flex items-center gap-1.5 text-sm text-green-700 dark:text-green-400 hover:text-green-800 dark:hover:text-green-300 font-medium"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
              </svg>
              Dodaj red
            </button>

            <button
              type="submit"
              disabled={loading || !bulkGj.trim() || validBulkCount === 0}
              className="bg-green-700 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-green-800 disabled:opacity-50 ml-auto"
            >
              {loading
                ? "Snimam..."
                : `Sačuvaj ${validBulkCount > 0 ? `(${validBulkCount})` : ""}`}
            </button>
          </div>
        </form>
      )}

      {/* ── Status summary ────────────────────────────────────────────── */}
      {odjeli.length > 0 && (() => {
        const total = odjeliProjektanta.length;
        const dozDone = odjeliProjektanta.filter(o => o.doznaceno).length;
        const vlakDone = odjeliProjektanta.filter(o => o.vlakeProjektovane).length;
        const bothDone = odjeliProjektanta.filter(o => o.doznaceno && o.vlakeProjektovane).length;
        const brojOdjela = (id: string) => odjeli.filter((o) => vlasnikRjesenja.get(o.id)?.id === id).length;
        return (
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300 border border-green-200 dark:border-green-800">
              <svg viewBox="0 0 24 24" className="w-3 h-3 fill-current"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
              Doznaka: {dozDone}/{total}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              <svg viewBox="0 0 24 24" className="w-3 h-3 fill-current"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
              Vlake: {vlakDone}/{total}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              <svg viewBox="0 0 24 24" className="w-3 h-3 fill-current"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
              Oboje: {bothDone}/{total}
            </span>
            <label htmlFor="odjeli-projektant" className="sm:ml-auto inline-flex items-center gap-2 text-xs font-medium text-gray-600 dark:text-gray-300 print:hidden">
              Projektant
              <select id="odjeli-projektant" value={projektantFilter} onChange={(e) => setProjektantFilter(e.target.value)}
                className={`border rounded-lg px-2.5 py-1.5 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 ${
                  projektantFilter ? "border-green-600 dark:border-green-500" : "border-gray-300 dark:border-gray-600"
                }`}>
                <option value="">Svi projektanti</option>
                {projektanti.map((k) => <option key={k.id} value={k.id}>{imeKorisnika(k)} ({brojOdjela(k.id)})</option>)}
                <option value={BEZ_PROJEKTANTA}>Bez projektanta ({odjeli.filter((o) => !vlasnikRjesenja.has(o.id)).length})</option>
              </select>
            </label>
            {projektantFilter && (
              <span className="hidden print:inline text-sm">
                Projektant: {projektantFilter === BEZ_PROJEKTANTA ? "bez projektanta" : izabraniProjektant ? imeKorisnika(izabraniProjektant) : ""}
              </span>
            )}
          </div>
        );
      })()}

      {odjeli.length > 0 && (
        <div role="group" aria-label="Prikaži odjele" className="inline-flex flex-wrap gap-1 p-1 mb-4 rounded-lg bg-gray-100 dark:bg-gray-800 print:hidden">
          {FILTERI.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                filter === f.id
                  ? "bg-white dark:bg-gray-900 text-green-800 dark:text-green-300 shadow-sm"
                  : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100"
              }`}
            >
              {f.label}
              <span className="text-xs tabular-nums opacity-60">{odjeliProjektanta.filter(f.test).length}</span>
            </button>
          ))}
        </div>
      )}

      {/* ── Tabela grupirana po GJ ──────────────────────────────────────── */}
      {odjeli.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm px-4 py-8 text-center text-gray-600 dark:text-gray-400 text-sm">
          U planu za sječu {sjeca} još nema odjela. Upiši novi gore{vanPlana.length > 0 ? " ili izaberi postojeće ispod" : ""}.
        </div>
      ) : prikazani.length === 0 ? (
        <div className="bg-white dark:bg-gray-900 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 px-4 py-8 text-center text-gray-500 dark:text-gray-400 text-sm">
          Nema odjela u ovom prikazu.
          {" "}<button onClick={() => { setFilter("svi"); setProjektantFilter(""); }} className="text-green-700 dark:text-green-400 hover:underline font-medium">Prikaži sve</button>
        </div>
      ) : (
        (() => {
          const gjMap = new Map<string, OdjelRed[]>();
          for (const o of prikazani) {
            if (!gjMap.has(o.gj)) gjMap.set(o.gj, []);
            gjMap.get(o.gj)!.push(o);
          }
          // GJ s najsvježijim radom prva; unutar GJ zadnje rađeni odjeli prvi
          const sorted = Array.from(gjMap.entries())
            .map(([gj, items]) => [gj, [...items].sort(cmpPoAktivnosti)] as const)
            .sort(([ga, a], [gb, b]) => (b[0].zadnjiRad ?? "").localeCompare(a[0].zadnjiRad ?? "") || ga.localeCompare(gb, "bs", { numeric: true }));
          return (
            <div className="space-y-4">
              {sorted.map(([gj, items]) => {
                const totalHa = items.reduce((s, i) => s + (Number(i.povrsina) || 0), 0);
                const redovi = sortiraj(items, sort, (o, k) => {
                  const vlasnik = vlasnikRjesenja.get(o.id);
                  switch (k) {
                    case "broj": return String(o.broj);
                    case "povrsina": return Number(o.povrsina) || 0;
                    // nedodijeljeni idu na kraj pri sortiranju A–Ž
                    case "projektant": return vlasnik ? imeKorisnika(vlasnik) : "žžž";
                    case "doznaka": return o.doznaceno ? 1 : 0;
                    case "vlake": return o.vlakeProjektovane ? 1 : 0;
                    case "zadnji": return o.zadnjiRad ?? "";
                    case "proj": return o._count?.inzinjeri ?? 0;
                    case "unosi": return o._count?.unosi ?? 0;
                  }
                });
                return (
                  <div key={gj} className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
                    <div className="bg-green-700 px-4 py-2.5 flex items-center justify-between">
                      <span className="text-white font-semibold text-sm">{gj}</span>
                      <span className="text-green-200 text-xs">
                        {items.length} {items.length === 1 ? "odjel" : "odjela"} · {fmtFiksno(totalHa, 2)} ha
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                        <tr>
                          <SortTh label="Odjel br." col="broj" tekst stanje={sort} onChange={setSort} className="text-left px-3 py-2 text-gray-700 dark:text-gray-300 font-medium text-xs" />
                          <SortTh label="Površina (ha)" col="povrsina" stanje={sort} onChange={setSort} className="text-right px-3 py-2 text-gray-700 dark:text-gray-300 font-medium text-xs" />
                          <SortTh label="Projektant (rješenje)" col="projektant" tekst stanje={sort} onChange={setSort} className="text-left px-3 py-2 text-gray-700 dark:text-gray-300 font-medium text-xs" />
                          <SortTh label="Doznaka" col="doznaka" stanje={sort} onChange={setSort} className="text-center px-2 py-2 text-green-700 dark:text-green-400 font-medium text-xs" />
                          <SortTh label="Vlake" col="vlake" stanje={sort} onChange={setSort} className="text-center px-2 py-2 text-amber-600 dark:text-amber-400 font-medium text-xs" />
                          <SortTh label="Zadnji rad" col="zadnji" stanje={sort} onChange={setSort} className="text-right px-3 py-2 text-gray-700 dark:text-gray-300 font-medium text-xs" />
                          <SortTh label="Proj." col="proj" stanje={sort} onChange={setSort} className="text-right px-3 py-2 text-gray-700 dark:text-gray-300 font-medium text-xs hidden sm:table-cell" />
                          <SortTh label="Unosi" col="unosi" stanje={sort} onChange={setSort} className="text-right px-3 py-2 text-gray-700 dark:text-gray-300 font-medium text-xs hidden sm:table-cell" />
                          <th className="px-3 py-2 w-28 print:hidden"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {redovi.map((o) => (
                          <tr key={o.id} className={`border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 ${editId === o.id ? "bg-blue-50 dark:bg-blue-900/20" : ""}`}>
                            <td className="px-3 py-2.5 font-mono font-semibold text-gray-900 dark:text-gray-100">
                              {editId !== o.id && jeAktivan(o) && (
                                <span title="Rađeno u zadnjih 30 dana" className="inline-block w-2 h-2 mr-2 rounded-full bg-green-500 align-middle" />
                              )}
                              {editId === o.id ? (
                                <input
                                  aria-label={`Broj odjela ${o.gj} / ${o.broj}`}
                                  type="text"
                                  value={form.broj}
                                  onChange={(e) => setForm((f) => ({ ...f, broj: e.target.value }))}
                                  className="w-full border border-blue-400 rounded px-1.5 py-0.5 text-sm font-mono bg-white dark:bg-gray-800 dark:text-gray-100 outline-none"
                                />
                              ) : o.broj}
                              {editId !== o.id && <PrenosOznaka o={o} godina={godina} />}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-gray-800 dark:text-gray-200">
                              {editId === o.id ? (
                                <input
                                  aria-label={`Površina (ha) odjela ${o.gj} / ${o.broj}`}
                                  type="text"
                                  inputMode="decimal"
                                  value={form.povrsina}
                                  onChange={(e) => setForm((f) => ({ ...f, povrsina: e.target.value }))}
                                  onKeyDown={(e) => { if (e.key === "Enter") saveInlineEdit(); if (e.key === "Escape") cancelEdit(); }}
                                  className="w-full border border-blue-400 rounded px-1.5 py-0.5 text-sm text-right bg-white dark:bg-gray-800 dark:text-gray-100 outline-none"
                                />
                              ) : fmtFiksno(Number(o.povrsina) || 0, 2)}
                            </td>
                            <td className="px-3 py-2">
                              {(() => {
                                const vlasnik = vlasnikRjesenja.get(o.id);
                                return (
                                  <>
                                    <select
                                      aria-label={`Projektant odjela ${o.gj} / ${o.broj}`}
                                      value={vlasnik?.id ?? ""}
                                      disabled={rjesenjeSaving === o.id || odjelZakljucan(o)}
                                      onChange={(e) => promijeniRjesenje(o, e.target.value)}
                                      className={`print:hidden w-full max-w-[11rem] border rounded-md px-1.5 py-1 text-xs bg-white dark:bg-gray-800 disabled:opacity-50 ${
                                        vlasnik
                                          ? "border-amber-300 dark:border-amber-700 text-gray-900 dark:text-gray-100 font-medium"
                                          : "border-gray-300 dark:border-gray-600 text-gray-400 dark:text-gray-500"
                                      }`}
                                    >
                                      <option value="">— nije dodijeljen —</option>
                                      {vlasnik && !projektanti.some((k) => k.id === vlasnik.id) && (
                                        <option value={vlasnik.id}>{imeKorisnika(vlasnik)}</option>
                                      )}
                                      {projektanti.map((k) => <option key={k.id} value={k.id}>{imeKorisnika(k)}</option>)}
                                    </select>
                                    <span className="hidden print:inline text-xs">{vlasnik ? imeKorisnika(vlasnik) : "–"}</span>
                                  </>
                                );
                              })()}
                            </td>
                            <td className="px-2 py-2 text-center">
                              <StatusToggle
                                active={!!o.doznaceno}
                                spinning={toggling === `${o.id}-doz`}
                                zakljucan={odjelZakljucan(o)}
                                activeClass="bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300 border-green-300 dark:border-green-700"
                                inactiveClass="bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-600 border-gray-300 dark:border-gray-600"
                                onClick={() => toggleStatus(o, "doznaceno")}
                              />
                            </td>
                            <td className="px-2 py-2 text-center">
                              <StatusToggle
                                active={!!o.vlakeProjektovane}
                                spinning={toggling === `${o.id}-vlak`}
                                zakljucan={odjelZakljucan(o)}
                                activeClass="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border-amber-300 dark:border-amber-700"
                                inactiveClass="bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-600 border-gray-300 dark:border-gray-600"
                                onClick={() => toggleStatus(o, "vlakeProjektovane")}
                              />
                            </td>
                            <td className={`px-3 py-2.5 text-right text-xs tabular-nums whitespace-nowrap ${jeAktivan(o) ? "font-semibold text-green-700 dark:text-green-400" : "text-gray-500 dark:text-gray-400"}`}>
                              {zadnjiRadLabel(o.zadnjiRad)}
                            </td>
                            <td className="px-3 py-2.5 text-right text-gray-600 dark:text-gray-400 hidden sm:table-cell">{o._count?.inzinjeri ?? 0}</td>
                            <td className="px-3 py-2.5 text-right text-gray-600 dark:text-gray-400 hidden sm:table-cell">{o._count?.unosi ?? 0}</td>
                            <td className="px-3 py-2.5 text-right w-28 print:hidden">
                              {editId === o.id ? (
                                <div className="flex flex-col items-end gap-0.5">
                                  <button onClick={saveInlineEdit} disabled={loading} className="text-green-600 dark:text-green-400 hover:underline text-xs font-semibold">
                                    Sačuvaj
                                  </button>
                                  <button onClick={cancelEdit} className="text-gray-500 dark:text-gray-400 hover:underline text-xs">
                                    Odustani
                                  </button>
                                </div>
                              ) : !odjelZakljucan(o) && (
                                <div className="flex flex-col items-end gap-0.5">
                                  <button onClick={() => startEdit(o)} className="text-blue-600 dark:text-blue-400 hover:underline text-xs">
                                    Uredi
                                  </button>
                                  <button onClick={() => ukloniIzPlana(o)} className="whitespace-nowrap text-gray-600 dark:text-gray-300 hover:underline text-xs">
                                    Ukloni iz plana
                                  </button>
                                  {!o.arhiviran && <button onClick={() => handleArhiviraj(o)} className="text-amber-600 dark:text-amber-400 hover:underline text-xs">
                                    Arhiviraj
                                  </button>}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })()
      )}

      {!zakljucano && <VanPlana key={`van-${godina}`} odjeli={vanPlana} godina={godina} otvoreno={odjeli.length === 0} snima={dodajeUPlan} onDodaj={dodajUPlan} />}

      {arhivirani.length > 0 && (
        <div className="mt-6">
          <button
            onClick={() => setShowArhiva((v) => !v)}
            className="text-sm font-medium text-gray-600 dark:text-gray-300 hover:underline"
          >
            {showArhiva ? "▾" : "▸"} Arhivirani odjeli ({arhivirani.length})
          </button>
          {showArhiva && (
            <div className="mt-2 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-800">
              {arhivirani
                .sort(cmpOdjel)
                .map((o) => (
                  <div key={o.id} className="px-4 py-2.5 flex items-center gap-3 text-sm">
                    <span className="font-mono text-gray-500 dark:text-gray-400">{o.gj} / {o.broj}</span>
                    <span className="text-xs text-gray-400 dark:text-gray-500 tabular-nums">{fmtFiksno(Number(o.povrsina) || 0, 2)} ha</span>
                    <button onClick={() => vratiIzArhive(o)} className="ml-auto text-xs text-green-700 dark:text-green-400 hover:underline">
                      Vrati
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {confirmState && (
        <ConfirmModal
          msg={confirmState.msg}
          okLabel={confirmState.okLabel}
          okColor={confirmState.okColor}
          onOk={confirmState.onOk}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}

/** Odjel prenesen iz prošle godine, ili prenesen dalje u narednu */
function PrenosOznaka({ o, godina }: { o: Odjel; godina: number }) {
  const iz = o.poGodini?.[godina]?.prenesenoIz;
  const naredna = o.poGodini?.[godina + 1];
  const dalje = naredna?.prenesenoIz === godina && naredna.uPlanu;
  if (iz === undefined && !dalje) return null;
  return (
    <span className="ml-2 whitespace-nowrap rounded-full bg-amber-100 dark:bg-amber-900/50 px-2 py-0.5 font-sans text-[11px] font-semibold text-amber-800 dark:text-amber-200">
      {iz !== undefined ? `ostatak iz ${godinaSjece(iz)}` : `ostatak ide u ${godinaSjece(godina + 1)}`}
    </span>
  );
}
