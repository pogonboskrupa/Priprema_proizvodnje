"use client";
import { useMemo, useState } from "react";
import type { Korisnik, Odjel } from "@/lib/types";
import { upisiUPlan } from "@/lib/db";
import { fmtFiksno } from "@/lib/format";
import { porukaGreske } from "@/lib/zakljucavanje";
import { godinaSjece } from "@/lib/plan-sjece";
import { procitajTabelu, provjeriUvoz, redUTekst, type StatusReda } from "@/lib/uvoz-plana";

const STATUS: Record<StatusReda, { naziv: string; stil: string }> = {
  novi: { naziv: "novi odjel", stil: "bg-green-100 dark:bg-green-900/60 text-green-800 dark:text-green-200" },
  dodaj: { naziv: "postoji, ide u plan", stil: "bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200" },
  azuriraj: { naziv: "već u planu, mijenja se", stil: "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200" },
  greska: { naziv: "ne snima se", stil: "bg-red-100 dark:bg-red-900/60 text-red-800 dark:text-red-200" },
};
const VIDLJIVO = 200;

/** Lista plana kopirana iz Excela: pregled prije snimanja, neispravni redovi ostaju za popravku */
export function ZalijepiOdjele({ odjeli, projektanti, godina, onSnimljeno }: {
  odjeli: readonly Odjel[];
  projektanti: readonly Korisnik[];
  godina: number;
  onSnimljeno: (poruka: string) => Promise<void>;
}) {
  const [tekst, setTekst] = useState("");
  const [snima, setSnima] = useState(false);
  const [greska, setGreska] = useState("");
  const pregled = useMemo(
    () => provjeriUvoz(procitajTabelu(tekst), odjeli, projektanti, godina),
    [tekst, odjeli, projektanti, godina],
  );
  const stavke = pregled.flatMap((r) => (r.stavka ? [r.stavka] : []));
  const neispravni = pregled.filter((r) => r.status === "greska");

  async function snimi() {
    setSnima(true);
    setGreska("");
    try {
      await upisiUPlan(godina, stavke);
      setTekst(neispravni.map((r) => redUTekst(r.red)).join("\n"));
      await onSnimljeno(`U plan za sječu ${godinaSjece(godina)} upisano odjela: ${stavke.length}.${neispravni.length ? ` Nije snimljeno: ${neispravni.length} — ostali su u polju za popravku.` : ""}`);
    } catch (e) {
      setGreska(porukaGreske(e, "Lista nije snimljena. Provjeri internet i pokušaj ponovo."));
    } finally {
      setSnima(false);
    }
  }

  const td = "px-3 py-2";
  return (
    <section className="mb-6 space-y-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-5 shadow-sm print:hidden">
      <div>
        <label htmlFor="uvoz-plana" className="block text-sm font-semibold text-gray-800 dark:text-gray-100">Kopiraj redove u Excelu i zalijepi ih ovdje</label>
        <p className="mt-0.5 text-[13px] text-gray-500 dark:text-gray-400">
          Kolone redom: GJ, broj odjela, površina ha, četinari m³, lišćari m³, projektant. Ako kopiraš i zaglavlje, redoslijed nije bitan.
        </p>
        <textarea id="uvoz-plana" rows={5} value={tekst} onChange={(e) => setTekst(e.target.value)} spellCheck={false}
          className="mt-2 w-full whitespace-pre overflow-x-auto rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 py-2 font-mono text-[13px] text-gray-900 dark:text-gray-100" />
      </div>

      {tekst.trim() && pregled.length === 0 && <p className="text-sm text-amber-700 dark:text-amber-400">U zalijepljenom tekstu nema odjela.</p>}

      {pregled.length > 0 && (
        <>
          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800 text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
                <tr>
                  <th className={`${td} text-left`}>Odjel</th>
                  <th className={`${td} text-right`}>Ha</th>
                  <th className={`${td} text-right`}>Četinari m³</th>
                  <th className={`${td} text-right`}>Lišćari m³</th>
                  <th className={`${td} text-left`}>Projektant</th>
                  <th className={`${td} text-left`}>Šta se dešava</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 tabular-nums text-gray-800 dark:text-gray-100">
                {pregled.slice(0, VIDLJIVO).map((r, i) => {
                  const s = STATUS[r.status];
                  return (
                    <tr key={i}>
                      <td className={`${td} font-semibold`}>{r.red.gj || "?"} / {r.red.broj || "?"}</td>
                      <td className={`${td} text-right whitespace-nowrap`}>
                        {r.haPrije !== undefined && <span className="mr-1 text-xs text-gray-400 line-through">{fmtFiksno(r.haPrije, 2)}</span>}
                        {r.ha !== null && !Number.isNaN(r.ha) ? fmtFiksno(r.ha, 2) : r.red.ha || "–"}
                      </td>
                      <td className={`${td} text-right`}>{r.stavka?.polja.plan_cet?.toLocaleString("de-DE") ?? (r.red.cet || "–")}</td>
                      <td className={`${td} text-right`}>{r.stavka?.polja.plan_lis?.toLocaleString("de-DE") ?? (r.red.lis || "–")}</td>
                      <td className={td}>{r.projektant ? r.projektant.fullName || r.projektant.ime : "–"}</td>
                      <td className={td}>
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${s.stil}`}>{s.naziv}</span>
                        {r.greska && <span className="ml-2 text-xs text-red-700 dark:text-red-300">{r.greska}</span>}
                        {r.upozorenje && <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">{r.upozorenje}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pregled.length > VIDLJIVO && <p className="text-xs text-gray-500 dark:text-gray-400">Prikazano prvih {VIDLJIVO} od {pregled.length}; snimaju se svi ispravni.</p>}
          {greska && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{greska}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Precrtana površina je ona iz baze; nova važi samo za sječu {godinaSjece(godina)}. Prazna polja ne mijenjaju ništa.</p>
            <button type="button" onClick={snimi} disabled={snima || stavke.length === 0}
              className="rounded-lg bg-green-700 px-5 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-40">
              {snima ? "Snimam…" : `Snimi u plan (${stavke.length})`}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
