"use client";
import { useEffect, useState, useMemo, useRef, useId } from "react";
import { getOdjeli, getKorisnici, getUnosiZaDan, getUnosi, createUnos, updateUnos, deleteUnos } from "@/lib/db";
import { useAuth } from "@/context/AuthContext";
import { jeSuperAdmin } from "@/lib/sumarija";
import { jeVikend, praznik } from "@/lib/praznici";
import { useRouter } from "next/navigation";
import type { Odjel, UnosRada, VrstaRada, Korisnik } from "@/lib/types";
import { ConfirmModal } from "@/components/ConfirmModal";
import { fmtDateLong, localDateStr, fmtFiksno } from "@/lib/format";
import { recentOdjelIdsByInzinjer, splitOdjeliByRecent } from "@/lib/recent";
import { EVIDENCIJA_OD_DATUM } from "@/lib/godine";
import { isOffline } from "@/lib/firebase";
import { zabranaUpisa, zabranaIzmjene, krajTekucegMjeseca } from "@/lib/sihtarica";
import { useUnosiRefresh } from "@/hooks/useUnosiRefresh";
import { NEISPRAVAN_BROJ, NO_ODJEL_VRSTE, editFormToPayload, type UnosEditForm as EditForm } from "@/lib/unos-edit";
import { VRSTA, VRSTE, vrsta as vrstaStyle } from "@/lib/vrste";
import { UnosEditForm, inputSmCls, labelSmCls as labelCls } from "@/components/UnosEditForm";
import { useZakljucavanje } from "@/hooks/useZakljucavanje";
import { porukaGreske } from "@/lib/zakljucavanje";

const today = () => localDateStr();

type PendingRow = {
  odjelId: string;
  vrsta: VrstaRada | "";
  brojStabala: string;
  hektari: string;
  kilometri: string;
  napomena: string;
};

function emptyPending(): PendingRow {
  return { odjelId: "", vrsta: "", brojStabala: "", hektari: "", kilometri: "", napomena: "" };
}

function pendingToPayload(p: PendingRow) {
  if (!p.vrsta) return { ok: false as const, error: "" };
  return editFormToPayload({ ...p, vrsta: p.vrsta });
}

const emptyEditForm = (): EditForm => ({
  odjelId: "", vrsta: "DOZNAKA",
  brojStabala: "", hektari: "", kilometri: "", napomena: "",
});

function shiftDay(d: string, delta: number) {
  const [y, m, day] = d.split("-").map(Number);
  return localDateStr(new Date(y, m - 1, day + delta));
}
// subota i nedjelja se zadano ne prikazuju: pomak ih preskače dok se ne uključi "Vikend"
function preskociVikend(d: string, smjer: 1 | -1, vikend: boolean) {
  let x = d;
  while (!vikend && jeVikend(x)) x = shiftDay(x, smjer);
  return x;
}
const prevDay = (d: string, vikend: boolean) => preskociVikend(shiftDay(d, -1), -1, vikend);
const nextDay = (d: string, vikend: boolean) => preskociVikend(shiftDay(d, 1), 1, vikend);

function displayKorisnik(k: Korisnik) {
  return k.fullName || k.ime;
}

// ── RosterNewRow ──────────────────────────────────────────────────────────────

function RosterNewRow({
  korisnik, pending, odjeli, recentOdjelIds, onUpdate, onSave, saving,
}: {
  korisnik: Korisnik;
  pending: PendingRow;
  odjeli: Odjel[];
  recentOdjelIds: string[];
  onUpdate: (patch: Partial<PendingRow>) => void;
  onSave: () => void;
  saving: boolean;
}) {
  const { recent: recentOdjeli, rest: sortedOdjeli } = splitOdjeliByRecent(odjeli, recentOdjelIds);
  const uid = useId();

  const noOdjelNeeded = pending.vrsta ? NO_ODJEL_VRSTE.has(pending.vrsta) : false;
  const parsed = pendingToPayload(pending);
  const isReady = parsed.ok;
  // šta još fali, tek kad je vrsta odabrana — prazan red ne treba upozorenje
  const nedostaje = !parsed.ok && pending.vrsta ? parsed.error : "";

  return (
    <div className="px-3 py-3 space-y-2">
      {/* Save button */}
      <div className="flex items-center justify-end gap-2 empty:hidden">
        {isReady && (
          <button
            onClick={onSave}
            disabled={saving}
            className="shrink-0 text-xs bg-green-600 text-white px-3 py-1 rounded-lg hover:bg-green-700 disabled:opacity-50 font-semibold transition-colors"
          >
            {saving ? "..." : "Sačuvaj"}
          </button>
        )}
        {nedostaje && (
          <span className={`shrink-0 text-xs ${nedostaje === NEISPRAVAN_BROJ ? "text-red-600 dark:text-red-400" : "text-gray-400 dark:text-gray-500"}`}>
            {nedostaje}
          </span>
        )}
      </div>

      {/* Odjel + Vrsta chips row */}
      <div className="flex flex-wrap items-start gap-2">
        {!noOdjelNeeded && (
          <div className="shrink-0" style={{ minWidth: 200 }}>
            <select
              aria-label={`Odjel — ${displayKorisnik(korisnik)}`}
              className={inputSmCls}
              value={pending.odjelId}
              onChange={(e) => onUpdate({ odjelId: e.target.value })}
            >
              <option value="">Odjel...</option>
              {recentOdjeli.length > 0 && (
                <optgroup label="Nedavno rađeni">
                  {recentOdjeli.map((o) => (
                    <option key={o.id} value={o.id}>{o.gj} / {o.broj}</option>
                  ))}
                </optgroup>
              )}
              <optgroup label={recentOdjeli.length > 0 ? "Ostali odjeli" : "Odjeli"}>
                {sortedOdjeli.map((o) => (
                  <option key={o.id} value={o.id}>{o.gj} / {o.broj}</option>
                ))}
              </optgroup>
            </select>
          </div>
        )}

        <div className="flex flex-wrap gap-1">
          {VRSTE.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => onUpdate({
                vrsta: pending.vrsta === v ? "" : v,
                brojStabala: "", hektari: "", kilometri: "",
              })}
              className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${
                pending.vrsta === v
                  ? VRSTA[v].btnActive
                  : "border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:border-gray-400 dark:hover:border-gray-500 bg-white dark:bg-gray-900"
              }`}
            >
              {VRSTA[v].label}
            </button>
          ))}
        </div>
      </div>

      {pending.vrsta && (
        <div className="flex gap-2 flex-wrap pl-0.5">
          {pending.vrsta === "DOZNAKA" && (
            <>
              <div className="w-24">
                <label htmlFor={`${uid}-stabala`} className={labelCls}>Stabala</label>
                <input id={`${uid}-stabala`} type="text" inputMode="numeric" className={inputSmCls}
                  value={pending.brojStabala} placeholder="0"
                  onChange={(e) => onUpdate({ brojStabala: e.target.value })} />
              </div>
              <div className="w-28">
                <label htmlFor={`${uid}-ha`} className={labelCls}>Hektari (ha)</label>
                <input id={`${uid}-ha`} type="text" inputMode="decimal" className={inputSmCls}
                  value={pending.hektari} placeholder="0.00"
                  onChange={(e) => onUpdate({ hektari: e.target.value })} />
              </div>
            </>
          )}
          {pending.vrsta === "VLAKA" && (
            <div className="w-28">
              <label htmlFor={`${uid}-km`} className={labelCls}>Kilometri (km)</label>
              <input id={`${uid}-km`} type="text" inputMode="decimal" className={inputSmCls}
                value={pending.kilometri} placeholder="0.00"
                onChange={(e) => onUpdate({ kilometri: e.target.value })} />
            </div>
          )}
          <div className="flex-1 min-w-[130px]">
            <label htmlFor={`${uid}-napomena`} className={labelCls}>Napomena</label>
            <input id={`${uid}-napomena`} type="text" maxLength={200} className={inputSmCls}
              value={pending.napomena} placeholder="(opcionalno)"
              onChange={(e) => onUpdate({ napomena: e.target.value })} />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function UnosUcinkaPage() {
  const { session, loading: authLoading } = useAuth();
  const router = useRouter();
  // Šef sektora ne unosi učinak; vodeći projektanti i operateri da
  const canAccess = (session?.role === "admin" && !jeSuperAdmin(session)) || session?.operater === true;

  const [vikend, setVikend] = useState(false);
  const [datum, setDatum] = useState(() => preskociVikend(today(), -1, false));
  // /unos-ucinka?datum=YYYY-MM-DD (veza iz pregleda tima); vikend uključuje prikaz vikenda
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("datum");
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- jednokratno čitanje URL parametra
    if (jeVikend(d)) setVikend(true);
    setDatum(d);
  }, []);
  const [unosi, setUnosi] = useState<UnosRada[]>([]);
  const [odjeli, setOdjeli] = useState<Odjel[]>([]);
  const [korisnici, setKorisnici] = useState<Korisnik[]>([]);
  const [fetching, setFetching] = useState(false);

  const [allUnosi, setAllUnosi] = useState<UnosRada[]>([]);
  const [pendingRows, setPendingRows] = useState<Record<string, PendingRow>>({});
  const [savingRow, setSavingRow] = useState<string | null>(null);
  const [batchSaving, setBatchSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const [editId, setEditId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState(emptyEditForm());
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const [confirmState, setConfirmState] = useState<{ msg: string; onOk: () => void } | null>(null);
  // snimanje offline čeka i do 10 s; za to vrijeme korisnik može preći na drugi dan
  const datumRef = useRef(datum);
  const { zakljucan, minDatum } = useZakljucavanje();
  const minDan = minDatum && minDatum > EVIDENCIJA_OD_DATUM ? minDatum : EVIDENCIJA_OD_DATUM;
  const danZakljucan = zakljucan(datum);
  useEffect(() => { datumRef.current = datum; }, [datum]);

  useEffect(() => {
    if (!authLoading && !session) { router.replace("/login/"); return; }
    if (!authLoading && session && !canAccess) router.replace("/");
  }, [session, authLoading]);

  useEffect(() => {
    Promise.all([getOdjeli(), getKorisnici(), getUnosi()]).then(([od, kor, allUn]) => {
      setAllUnosi(allUn);
      const workers = kor
        // vodeći projektanti vode vlastitu evidenciju kroz Unos rada, ne kroz zajedničku listu
        .filter((k) => k.role === "worker")
        .sort((a, b) => displayKorisnik(a).localeCompare(displayKorisnik(b)));
      setOdjeli(od);
      setKorisnici(workers);
      // Pre-populate odjel for workers assigned to exactly one department
      const auto: Record<string, PendingRow> = {};
      workers.forEach((k) => {
        if (k.odjeliIds?.length === 1) {
          auto[k.id] = { ...emptyPending(), odjelId: k.odjeliIds[0] };
        }
      });
      setPendingRows(auto);
    }).catch(() => setMsg("Greška pri učitavanju podataka. Osvježi stranicu."));
  }, []);

  // promjena dana zatvara izmjenu i prikazuje učitavanje; osvježavanje uživo to ne radi
  useEffect(() => { setEditId(null); setFetching(true); }, [datum]);

  const [refreshTick, setRefreshTick] = useState(0);
  useUnosiRefresh(() => setRefreshTick((t) => t + 1));

  useEffect(() => {
    if (!session) return;
    // brzo listanje dana: kasni odgovor za prethodni dan ne smije pregaziti tekući
    let cancelled = false;
    getUnosiZaDan(datum)
      .then((u) => { if (!cancelled) setUnosi(u); })
      .catch(() => { if (!cancelled) setMsg("Greška pri učitavanju dana. Provjeri internet."); })
      .finally(() => { if (!cancelled) setFetching(false); });
    return () => { cancelled = true; };
  }, [session, datum, refreshTick]);

  const recentOdjeliPerKorisnik = useMemo(() => recentOdjelIdsByInzinjer(allUnosi), [allUnosi]);

  if (authLoading || !session) return null;

  const existingMap = new Map<string, UnosRada[]>();
  for (const u of unosi) existingMap.set(u.inzinjerId, [...(existingMap.get(u.inzinjerId) ?? []), u]);
  // jedan dan = jedan unos: red za novi unos samo kad projektant taj dan nema ništa
  const showsNewRow = (id: string) => !existingMap.has(id);

  function getPending(korisnikId: string): PendingRow {
    return pendingRows[korisnikId] ?? emptyPending();
  }

  function updatePending(korisnikId: string, patch: Partial<PendingRow>) {
    setPendingRows((prev) => ({
      ...prev,
      [korisnikId]: { ...(prev[korisnikId] ?? emptyPending()), ...patch },
    }));
  }

  function isPendingReady(p: PendingRow | undefined) {
    return !!p && pendingToPayload(p).ok;
  }

  const readyCount = korisnici.filter((k) =>
    showsNewRow(k.id) && isPendingReady(pendingRows[k.id])
  ).length;

  function zabranaZa(korisnikId: string, p: PendingRow): string | null {
    const parsed = pendingToPayload(p);
    if (!parsed.ok) return parsed.error;
    return zabranaUpisa(datum, unosi.filter((u) => u.inzinjerId === korisnikId), parsed.data.vrsta);
  }

  async function createFromPending(korisnikId: string, p: PendingRow) {
    const parsed = pendingToPayload(p);
    if (!parsed.ok) throw new Error(parsed.error);
    const d = parsed.data;
    const created = await createUnos({
      datum, vrsta: d.vrsta,
      inzinjerId: korisnikId, odjelId: d.odjelId ?? undefined,
      brojStabala: d.brojStabala ?? undefined,
      hektari: d.hektari ?? undefined,
      kilometri: d.kilometri ?? undefined,
      napomena: d.napomena ?? undefined,
      createdById: session!.userId, createdByRole: session!.role,
    });
    setAllUnosi((prev) => [created, ...prev]);
  }

  async function osvjeziDan(d: string) {
    const fresh = await getUnosiZaDan(d);
    if (d === datumRef.current) setUnosi(fresh);
  }

  function showMsg(m: string) {
    setMsg(m);
    setTimeout(() => setMsg(""), 4000);
  }

  async function savePendingRow(korisnikId: string) {
    const p = pendingRows[korisnikId];
    if (!isPendingReady(p)) return;
    const z = zabranaZa(korisnikId, p);
    if (z) { showMsg(z); return; }
    setSavingRow(korisnikId);
    try {
      await createFromPending(korisnikId, p);
      await osvjeziDan(datum);
      setPendingRows((prev) => {
        const next = { ...prev };
        // Reset to auto-populate if single odjel
        const k = korisnici.find((k) => k.id === korisnikId);
        next[korisnikId] = k?.odjeliIds?.length === 1
          ? { ...emptyPending(), odjelId: k.odjeliIds[0] }
          : emptyPending();
        return next;
      });
    } catch (e) {
      showMsg(`Greška: ${porukaGreske(e, "snimanje nije uspjelo. Pokušaj ponovo.")}`);
    } finally {
      setSavingRow(null);
    }
  }

  async function saveAllReady() {
    const kandidati = korisnici.filter((k) =>
      showsNewRow(k.id) && isPendingReady(pendingRows[k.id])
    );
    // redove koji krše pravila preskoči i ostavi popunjene da se isprave
    const odbijeni = kandidati.filter((k) => zabranaZa(k.id, pendingRows[k.id]));
    const ready = kandidati.filter((k) => !odbijeni.includes(k));
    if (!ready.length) {
      if (odbijeni.length) showMsg(`${displayKorisnik(odbijeni[0])}: ${zabranaZa(odbijeni[0].id, pendingRows[odbijeni[0].id])}`);
      return;
    }
    setBatchSaving(true);
    try {
      await Promise.all(ready.map((k) => createFromPending(k.id, pendingRows[k.id])));
      await osvjeziDan(datum);
      // Reset saved rows to auto-populate
      setPendingRows((prev) => {
        const auto: Record<string, PendingRow> = {};
        korisnici.forEach((k) => {
          if (odbijeni.includes(k)) auto[k.id] = prev[k.id];
          else if (k.odjeliIds?.length === 1) {
            auto[k.id] = { ...emptyPending(), odjelId: k.odjeliIds[0] };
          }
        });
        return auto;
      });
      showMsg(`Sačuvano ${ready.length} unos${ready.length === 1 ? "" : "a"} ✓${isOffline() ? " (offline — poslaće se kad bude signala)" : ""}`
        + (odbijeni.length ? ` · ${odbijeni.length} nije sačuvano: ${displayKorisnik(odbijeni[0])} — ${zabranaZa(odbijeni[0].id, pendingRows[odbijeni[0].id])}` : ""));
    } catch (e) {
      showMsg(`Greška: ${porukaGreske(e, "dio unosa nije sačuvan. Provjeri listu i pokušaj ponovo.")}`);
      await osvjeziDan(datum).catch(() => {});
    } finally {
      setBatchSaving(false);
    }
  }

  function startEdit(u: UnosRada) {
    setEditId(u.id);
    setEditError("");
    setEditForm({
      odjelId: u.odjelId ?? "",
      vrsta: u.vrsta,
      brojStabala: u.brojStabala != null ? String(u.brojStabala) : "",
      hektari: u.hektari != null ? String(u.hektari) : "",
      kilometri: u.kilometri != null ? String(u.kilometri) : "",
      napomena: u.napomena ?? "",
    });
  }

  async function handleSaveEdit() {
    if (!editId) return;
    const parsed = editFormToPayload(editForm);
    if (!parsed.ok) { setEditError(parsed.error); return; }
    const original = unosi.find((u) => u.id === editId);
    const z = original && zabranaIzmjene(original, parsed.data.vrsta, unosi);
    if (z) { setEditError(z); return; }
    setEditSaving(true);
    setEditError("");
    try {
      await updateUnos(editId, {
        ...parsed.data,
        updatedById: session!.userId,
        updatedByRole: session!.role,
      });
      setEditId(null);
      await osvjeziDan(datum);
    } catch (e) {
      setEditError(porukaGreske(e, "Greška pri snimanju. Pokušaj ponovo."));
    } finally {
      setEditSaving(false);
    }
  }

  function handleDelete(id: string) {
    setConfirmState({
      msg: "Obrisati ovaj unos?",
      onOk: async () => {
        setConfirmState(null);
        try {
          await deleteUnos(id);
          setUnosi((prev) => prev.filter((u) => u.id !== id));
          setAllUnosi((prev) => prev.filter((u) => u.id !== id));
        } catch (e) {
          showMsg(`Greška: ${porukaGreske(e, "brisanje nije uspjelo.")}`);
        }
      },
    });
  }

  return (
    <div>
      {/* Header */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mr-auto">Unos učinka</h1>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setDatum(prevDay(datum, vikend))}
            disabled={prevDay(datum, vikend) < minDan}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 disabled:opacity-40"
          >‹</button>
          <input
            type="date" value={datum} aria-label="Datum unosa"
            min={minDan}
            max={krajTekucegMjeseca()}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              if (v < minDan || v > krajTekucegMjeseca()) return;
              // ručno odabran vikend ga uključuje, da dan ostane vidljiv i da se može kretati
              if (jeVikend(v)) setVikend(true);
              setDatum(v);
            }}
            className="border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
          />
          <button
            onClick={() => setDatum(nextDay(datum, vikend))}
            disabled={nextDay(datum, vikend) > krajTekucegMjeseca()}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 disabled:opacity-40"
          >›</button>
        </div>
        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 dark:text-gray-300 cursor-pointer select-none">
          <input type="checkbox" checked={vikend} className="h-4 w-4 accent-green-700"
            onChange={(e) => {
              setVikend(e.target.checked);
              // isključen vikend ne smije ostati prikazan: vrati na zadnji radni dan prije
              if (!e.target.checked) setDatum((d) => preskociVikend(d, -1, false));
            }} />
          Prikaži vikend
        </label>
        {readyCount > 0 && !danZakljucan && (
          <button
            onClick={saveAllReady}
            disabled={batchSaving}
            className="bg-green-700 text-white px-4 py-1.5 rounded-lg text-sm font-semibold hover:bg-green-800 disabled:opacity-50 transition-colors"
          >
            {batchSaving ? "Snimam..." : `Sačuvaj sve (${readyCount})`}
          </button>
        )}
      </div>

      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 flex flex-wrap items-center gap-2">
        <span className="capitalize">{fmtDateLong(datum)}</span>
        {praznik(datum) && (
          <span className="rounded-full bg-rose-100 dark:bg-rose-950 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
            Praznik — {praznik(datum)}
          </span>
        )}
      </p>

      {msg && (
        <div className={`mb-4 rounded-lg px-4 py-2.5 text-sm border ${
          msg.startsWith("Greška")
            ? "bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300"
            : "bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800 text-green-700 dark:text-green-300"
        }`}>
          {msg}
        </div>
      )}

      {/* Roster */}
      {fetching ? (
        <div className="py-12 text-center text-sm text-gray-400 dark:text-gray-500">Učitavanje...</div>
      ) : korisnici.length === 0 ? (
        <div className="py-12 text-center text-sm text-gray-400 dark:text-gray-500">Nema projektanata.</div>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {korisnici.map((k) => {
            const entries = existingMap.get(k.id) ?? [];
            const newRow = !danZakljucan && showsNewRow(k.id) && (
              <RosterNewRow
                korisnik={k}
                pending={getPending(k.id)}
                odjeli={odjeli}
                recentOdjelIds={recentOdjeliPerKorisnik.get(k.id) ?? []}
                onUpdate={(patch) => updatePending(k.id, patch)}
                onSave={() => savePendingRow(k.id)}
                saving={savingRow === k.id}
              />
            );

            return (
              <section key={k.id} aria-label={displayKorisnik(k)}
                className="min-w-0 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm divide-y divide-gray-100 dark:divide-gray-800">
                <header className="flex items-center justify-between gap-2 bg-gray-50 dark:bg-gray-800/60 px-3 py-2">
                  <h2 className="truncate text-sm font-bold text-gray-900 dark:text-gray-50">{displayKorisnik(k)}</h2>
                  <span className={`shrink-0 text-xs font-semibold ${entries.length ? "text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}`}>
                    {entries.length ? "✓ upisano" : "nije upisano"}
                  </span>
                </header>
                {entries.map((u) => {

                  if (editId === u.id) {
                    return (
                      <div key={u.id} className="px-3 py-3 bg-blue-50 dark:bg-blue-950/30 space-y-3">
                        <UnosEditForm
                          form={editForm}
                          onChange={(patch) => setEditForm((f) => ({ ...f, ...patch }))}
                          odjeli={odjeli}
                          saving={editSaving}
                          error={editError}
                          onSubmit={handleSaveEdit}
                          onCancel={() => setEditId(null)}
                        />
                      </div>
                    );
                  }

                  const st = vrstaStyle(u.vrsta);
                  return (
                    <div key={u.id} className="px-3 py-2.5 flex items-center gap-2 flex-wrap">
                      {u.odjel && (
                        <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0">
                          {u.odjel.gj}/{u.odjel.broj}
                        </span>
                      )}
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${st.badge}`}>
                        {st.label}
                      </span>
                      {u.vrsta === "DOZNAKA" && (
                        <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                          {u.brojStabala != null ? `${u.brojStabala} st` : ""}
                          {u.hektari != null ? ` · ${fmtFiksno(u.hektari, 2)} ha` : ""}
                        </span>
                      )}
                      {u.vrsta === "VLAKA" && u.kilometri != null && (
                        <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">{fmtFiksno(u.kilometri, 2)} km</span>
                      )}
                      {u.napomena && (
                        <span className="text-xs text-gray-400 dark:text-gray-500 italic">{u.napomena}</span>
                      )}
                      {!danZakljucan && <div className="ml-auto flex items-center gap-3 shrink-0">
                        <button onClick={() => startEdit(u)} className="text-blue-600 dark:text-blue-400 hover:underline text-xs">
                          Uredi
                        </button>
                        <button onClick={() => handleDelete(u.id)} className="text-red-500 dark:text-red-400 hover:underline text-xs">
                          Obriši
                        </button>
                      </div>}
                    </div>
                  );
                })}
                {newRow}
              </section>
            );
          })}
        </div>
      )}

      {confirmState && (
        <ConfirmModal
          msg={confirmState.msg}
          onOk={confirmState.onOk}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
