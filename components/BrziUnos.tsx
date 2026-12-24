"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { createUnos, getOdjeli, getUnosi } from "@/lib/db";
import type { Odjel, UnosRada, VrstaRada } from "@/lib/types";
import { VRSTA } from "@/lib/vrste";
import { prijedlogIzZadnjeg } from "@/lib/brzi-unos";
import { editFormToPayload, NO_ODJEL_VRSTE } from "@/lib/unos-edit";
import { grupeOdjela, recentOdjelIdsByInzinjer } from "@/lib/recent";
import { projektantOdjela } from "@/lib/plan-sjece";
import { krajTekucegMjeseca, ucinakLabel, VRSTE_UNAPRIJED, zabranaUpisa } from "@/lib/sihtarica";
import { useZakljucavanje } from "@/hooks/useZakljucavanje";
import { porukaGreske } from "@/lib/zakljucavanje";
import { EVIDENCIJA_OD_DATUM } from "@/lib/godine";
import { fmtDateLong, localDateStr, parseDecimal } from "@/lib/format";
import { jeNedjelja } from "@/lib/praznici";
import { isOffline } from "@/lib/firebase";
import { OdjelPlocica } from "@/components/OdjelPlocica";
import { OdjelNapomena, OdjelOpcije } from "@/components/OdjelOpcije";
import { Icon } from "@/components/Icon";

const RAD: readonly VrstaRada[] = ["DOZNAKA", "VLAKA", "TEREN", "KANCELARIJA"];
const ODSUSTVO_CESTO: readonly VrstaRada[] = ["GODISNJI", "BOLOVANJE", "PRAZNIK"];
const ODSUSTVO_OSTALO: readonly VrstaRada[] = ["CLAN76", "PLACENO"];

const polje = "w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-950 px-3 py-2.5 text-sm text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-zig-600";
const oznaka = "block text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2";

/**
 * Upis dana s bilo kojeg ekrana: vlastitog, ili (za) druge osobe iz pregleda tima.
 * Puna forma (više dana, historija, izmjene) ostaje na /unos odnosno /unos-ucinka.
 */
export function BrziUnos({ pocetniDatum, za, onZatvori }: { pocetniDatum: string; za?: { id: string; ime: string }; onZatvori: () => void }) {
  const { session } = useAuth();
  const { zakljucan, minDatum } = useZakljucavanje();
  const minUnos = minDatum && minDatum > EVIDENCIJA_OD_DATUM ? minDatum : EVIDENCIJA_OD_DATUM;

  const [datum, setDatum] = useState(pocetniDatum);
  const [biraDatum, setBiraDatum] = useState(false);
  const [odjeli, setOdjeli] = useState<Odjel[]>([]);
  const [mojiUnosi, setMojiUnosi] = useState<UnosRada[] | null>(null);
  // null = korisnik još nije birao, pa vrijedi prijedlog iz zadnjeg rada
  const [vrstaIzbor, setVrstaIzbor] = useState<VrstaRada | null>(null);
  const [odjelIzbor, setOdjelIzbor] = useState<string | null>(null);
  const [sviOdjeli, setSviOdjeli] = useState(false);
  const [ostalaOdsustva, setOstalaOdsustva] = useState(false);
  const [stabala, setStabala] = useState("");
  const [hektari, setHektari] = useState("");
  const [km, setKm] = useState("");
  const [napomena, setNapomena] = useState<string | null>(null);
  const [greska, setGreska] = useState("");
  const [snima, setSnima] = useState(false);
  const [sacuvano, setSacuvano] = useState("");

  const userId = za?.id ?? session?.userId;

  useEffect(() => {
    if (!userId) return;
    let otkazano = false;
    Promise.all([getOdjeli(), getUnosi()])
      .then(([od, un]) => {
        if (otkazano) return;
        setOdjeli(od);
        setMojiUnosi(un.filter((u) => u.inzinjerId === userId));
      })
      .catch(() => { if (!otkazano) setGreska("Podaci nisu učitani. Provjeri internet i pokušaj ponovo."); });
    return () => { otkazano = true; };
  }, [userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onZatvori(); };
    window.addEventListener("keydown", onKey);
    const prije = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prije; };
  }, [onZatvori]);

  const prijedlog = useMemo(() => (mojiUnosi ? prijedlogIzZadnjeg(mojiUnosi, datum) : null), [mojiUnosi, datum]);
  // unaprijed se upisuju samo odsustva, pa je za budući dan zadan godišnji
  const vrsta = vrstaIzbor ?? (datum > localDateStr() ? "GODISNJI" : prijedlog?.vrsta ?? "DOZNAKA");
  const trebaOdjel = !NO_ODJEL_VRSTE.has(vrsta);
  const grupe = useMemo(
    () => grupeOdjela(odjeli, (userId && mojiUnosi ? recentOdjelIdsByInzinjer(mojiUnosi).get(userId) : undefined) ?? [], datum),
    [odjeli, mojiUnosi, userId, datum],
  );
  // prijedlog iz zadnjeg rada vrijedi dok je odjel aktuelan; arhiviran, tuđi ili završen se ne smije tiho upisati
  const prijedlogOdjel = grupe.nedavno.some((o) => o.id === prijedlog?.odjelId) ? prijedlog?.odjelId : undefined;
  const odjelId = (odjelIzbor && odjeli.some((o) => o.id === odjelIzbor) ? odjelIzbor : prijedlogOdjel) ?? "";

  const plocice = useMemo(() => {
    // dok nema skorašnjeg rada u novom planu, nude se odjeli dodijeljeni ovom projektantu
    const dodijeljeni = userId ? grupe.uPlanu.filter((o) => projektantOdjela(o, grupe.godina, new Map()) === userId) : [];
    const prvi = [...grupe.nedavno.slice(0, 3), ...dodijeljeni].slice(0, 3);
    const izabrani = odjeli.find((o) => o.id === odjelId);
    return izabrani && !prvi.some((o) => o.id === izabrani.id) ? [izabrani, ...prvi.slice(0, 2)] : prvi;
  }, [odjeli, odjelId, grupe, userId]);

  const dnevni = useMemo(() => (mojiUnosi ?? []).filter((u) => u.datum.slice(0, 10) === datum), [mojiUnosi, datum]);
  // zadnji unos iste vrste na istom odjelu — samo kao nagovještaj u praznom polju
  const zadnjiIsti = useMemo(
    () => (mojiUnosi ?? []).filter((u) => u.vrsta === vrsta && u.odjelId === odjelId).sort((a, b) => b.datum.localeCompare(a.datum))[0],
    [mojiUnosi, vrsta, odjelId],
  );

  const danas = localDateStr();
  const maxDatum = VRSTE_UNAPRIJED.has(vrsta) ? krajTekucegMjeseca() : danas;
  const zabrana =
    jeNedjelja(datum) ? "Nedjelja je neradni dan — unos nije moguć."
    : zakljucan(datum) ? "Ovaj mjesec je zaključan."
    : datum < minUnos ? "Datum je prije početka evidencije."
    : mojiUnosi ? zabranaUpisa(datum, dnevni, vrsta) : null;

  function odaberiVrstu(v: VrstaRada) {
    setVrstaIzbor(v);
    setGreska("");
    if (!VRSTE_UNAPRIJED.has(v) && datum > danas) setDatum(danas);
  }

  async function sacuvaj() {
    if (!session || !userId) return;
    const rezultat = editFormToPayload({ vrsta, odjelId, brojStabala: stabala, hektari, kilometri: km, napomena: napomena ?? "" });
    if (!rezultat.ok) { setGreska(rezultat.error); return; }
    const d = rezultat.data;
    setSnima(true);
    setGreska("");
    try {
      await createUnos({
        datum,
        vrsta: d.vrsta,
        inzinjerId: userId,
        odjelId: d.odjelId ?? "",
        brojStabala: d.brojStabala ?? undefined,
        hektari: d.hektari ?? undefined,
        kilometri: d.kilometri ?? undefined,
        napomena: d.napomena ?? undefined,
        createdById: session.userId,
        createdByRole: session.role,
      });
      setSacuvano(isOffline() ? "Sačuvano — poslaće se kad bude signala" : "Sačuvano");
      setTimeout(onZatvori, 900);
    } catch (e) {
      setGreska(porukaGreske(e, "Unos nije sačuvan. Pokušaj ponovo."));
      setSnima(false);
    }
  }

  const jeDanas = datum === danas;
  const cipOdsustva = (v: VrstaRada) => (
    <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => odaberiVrstu(v)}
      className={`rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors ${
        vrsta === v ? `${VRSTA[v].badge} border-current` : "border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-200"
      }`}>
      {VRSTA[v].label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-[90] flex items-end md:items-center justify-center print:hidden" role="dialog" aria-modal="true" aria-labelledby="brzi-naslov">
      <button type="button" aria-label="Zatvori" tabIndex={-1} onClick={onZatvori} className="absolute inset-0 bg-green-950/55" />
      <div className="relative w-full md:max-w-md max-h-[94dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-gray-900 shadow-2xl">
        <div className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-gray-300 dark:bg-gray-700 md:hidden" aria-hidden />

        <div className="flex items-start justify-between gap-3 px-5 pt-3">
          <div>
            <h2 id="brzi-naslov" className="text-xl font-bold text-gray-900 dark:text-gray-50">{za ? za.ime : jeDanas ? "Upis za danas" : "Upis za dan"}</h2>
            <p className="text-[13px] text-gray-500 dark:text-gray-400">
              {fmtDateLong(datum).toLowerCase()} ·{" "}
              <button type="button" onClick={() => setBiraDatum((v) => !v)} className="font-bold text-green-800 dark:text-green-400">drugi dan</button>
            </p>
          </div>
          <button type="button" onClick={onZatvori} aria-label="Zatvori" className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
            <Icon name="close" className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 pb-3 pt-3 space-y-4">
          {biraDatum && (
            <div>
              <label htmlFor="brzi-datum" className={oznaka}>Datum</label>
              <input id="brzi-datum" type="date" value={datum} min={minUnos} max={maxDatum} className={polje}
                onChange={(e) => { if (e.target.value) { setDatum(e.target.value); setGreska(""); } }} />
              <Link href={za ? `/unos-ucinka?datum=${datum}` : `/unos?datum=${datum}`} onClick={onZatvori} className="mt-2 inline-block text-[13px] font-semibold text-green-800 dark:text-green-400">
                {za ? "Svi upisi tog dana → Unos učinka" : "Više dana odjednom ili historija → Unos rada"}
              </Link>
            </div>
          )}

          {dnevni.length > 0 && (
            <p className="rounded-xl bg-gray-100 dark:bg-gray-800 px-3 py-2 text-[13px] text-gray-700 dark:text-gray-200">
              Već upisano: {dnevni.map((u) => `${VRSTA[u.vrsta]?.label ?? u.vrsta}${u.odjel ? ` ${u.odjel.broj}` : ""}${ucinakLabel(u) ? ` (${ucinakLabel(u)})` : ""}`).join(", ")}
              {za && (
                <Link href={`/unos-ucinka?datum=${datum}`} onClick={onZatvori} className="ml-2 whitespace-nowrap font-bold text-green-800 dark:text-green-400">Izmijeni ili obriši →</Link>
              )}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Vrsta rada">
            {RAD.map((v) => (
              <button key={v} type="button" aria-pressed={vrsta === v} onClick={() => odaberiVrstu(v)}
                className={`flex h-13 items-center gap-2.5 rounded-2xl border-2 px-4 text-[15px] font-bold transition-colors ${
                  vrsta === v ? `${VRSTA[v].badge} border-current` : "border-gray-200 dark:border-gray-700 text-gray-800 dark:text-gray-100"
                }`}>
                <span aria-hidden className={`h-3 w-3 rounded ${VRSTA[v].dot}`} />
                {VRSTA[v].label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Odsustvo">
            {ODSUSTVO_CESTO.map(cipOdsustva)}
            {ostalaOdsustva || ODSUSTVO_OSTALO.includes(vrsta)
              ? ODSUSTVO_OSTALO.map(cipOdsustva)
              : <button type="button" onClick={() => setOstalaOdsustva(true)} className="rounded-full border border-gray-300 dark:border-gray-700 px-3 py-1.5 text-[13px] font-semibold text-gray-700 dark:text-gray-200">Više ▾</button>}
          </div>

          {trebaOdjel && (
            <div>
              <span className={oznaka}>Odjel</span>
              {plocice.length > 0 && !sviOdjeli ? (
                <div className="flex flex-wrap items-center gap-2">
                  {plocice.map((o) => (
                    <button key={o.id} type="button" aria-pressed={odjelId === o.id} aria-label={`Odjel ${o.gj} ${o.broj}`}
                      onClick={() => { setOdjelIzbor(o.id); setGreska(""); }}
                      className={`rounded-lg border-2 p-0.5 ${odjelId === o.id ? "border-zig-600" : "border-transparent"}`}>
                      <OdjelPlocica broj={o.broj} gj={o.gj} />
                    </button>
                  ))}
                  <button type="button" onClick={() => setSviOdjeli(true)} className="h-14 rounded-lg border border-dashed border-gray-300 dark:border-gray-700 px-4 text-[13px] font-bold text-green-800 dark:text-green-400">
                    Svi
                  </button>
                </div>
              ) : (
                <select aria-label="Odjel" value={odjelId} onChange={(e) => { setOdjelIzbor(e.target.value); setGreska(""); }} className={polje}>
                  <option value="">Odaberi odjel…</option>
                  <OdjelOpcije grupe={grupe} />
                </select>
              )}
              <OdjelNapomena odjeli={odjeli} odjelId={odjelId} datum={datum} />
            </div>
          )}

          {vrsta === "DOZNAKA" && (
            <div className="grid grid-cols-2 gap-3">
              <Koracnik id="brzi-stabala" label="Stabala" value={stabala} onChange={setStabala} korak={10} dec={0} zadnje={zadnjiIsti?.brojStabala} />
              <Koracnik id="brzi-ha" label="Hektara" value={hektari} onChange={setHektari} korak={0.1} dec={1} zadnje={zadnjiIsti?.hektari} />
            </div>
          )}
          {vrsta === "VLAKA" && <Koracnik id="brzi-km" label="Kilometara vlake" value={km} onChange={setKm} korak={0.1} dec={1} zadnje={zadnjiIsti?.kilometri} />}

          {napomena === null ? (
            <button type="button" onClick={() => setNapomena("")} className="text-[13px] font-bold text-green-800 dark:text-green-400">+ Napomena</button>
          ) : (
            <div>
              <label htmlFor="brzi-napomena" className={oznaka}>Napomena</label>
              <input id="brzi-napomena" autoFocus value={napomena} maxLength={200} onChange={(e) => setNapomena(e.target.value)} className={polje} />
            </div>
          )}
        </div>

        <div className="border-t border-gray-100 dark:border-gray-800 px-5 pt-3" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}>
          {(greska || zabrana) && <p role="alert" className="mb-2 text-[13px] font-medium text-red-700 dark:text-red-400">{greska || zabrana}</p>}
          <button type="button" onClick={sacuvaj} disabled={snima || !!zabrana || !mojiUnosi}
            className="tema-upis flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-zig-600 text-base font-bold text-white hover:bg-zig-700 disabled:opacity-45">
            {sacuvano ? `✓ ${sacuvano}` : snima ? "Čuvam…" : !mojiUnosi ? "Učitavam…" : `Sačuvaj: ${VRSTA[vrsta].label}`}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Broj s velikim tipkama − i +; ručni unos ostaje moguć */
function Koracnik({ id, label, value, onChange, korak, dec, zadnje }: {
  id: string; label: string; value: string; onChange: (v: string) => void; korak: number; dec: number; zadnje?: number | null;
}) {
  const pomjeri = (smjer: 1 | -1) => {
    const n = parseDecimal(value);
    const osnova = n !== null && !Number.isNaN(n) ? n : 0;
    const novi = Math.max(0, osnova + smjer * korak);
    onChange(novi === 0 ? "" : novi.toFixed(dec).replace(".", ","));
  };
  const tipka = "flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-800 text-xl font-bold text-gray-800 dark:text-gray-100 active:bg-gray-200";
  return (
    <div>
      <label htmlFor={id} className={oznaka}>{label}</label>
      <div className="flex items-center gap-1 rounded-2xl border border-gray-300 dark:border-gray-700 p-1 focus-within:ring-2 focus-within:ring-zig-600">
        <button type="button" onClick={() => pomjeri(-1)} aria-label={`${label}: manje`} className={tipka}>−</button>
        <input id={id} inputMode={dec ? "decimal" : "numeric"} value={value} onChange={(e) => onChange(e.target.value)}
          placeholder={zadnje ? String(zadnje).replace(".", ",") : "0"}
          className="w-full min-w-0 bg-transparent text-center text-xl font-bold text-gray-900 dark:text-gray-50 placeholder:text-gray-300 dark:placeholder:text-gray-600 focus:outline-none" />
        <button type="button" onClick={() => pomjeri(1)} aria-label={`${label}: više`} className={tipka}>+</button>
      </div>
    </div>
  );
}
