"use client";
import { useState } from "react";
import type { Odjel } from "@/lib/types";
import { godinaSjece, planoviOdjela } from "@/lib/plan-sjece";
import { fmtFiksno } from "@/lib/format";

/** Postojeći odjeli koji nisu u planu odabrane godine; više njih se dodaje odjednom */
export function VanPlana({ odjeli, godina, otvoreno, snima, onDodaj }: {
  odjeli: readonly Odjel[];
  godina: number;
  /** Prazan plan: lista je odmah otvorena */
  otvoreno: boolean;
  snima: boolean;
  onDodaj: (ids: string[]) => Promise<boolean>;
}) {
  const [rucno, setRucno] = useState<boolean | null>(null);
  const [oznaceni, setOznaceni] = useState<ReadonlySet<string>>(new Set());
  if (odjeli.length === 0) return null;

  const vidljivo = rucno ?? otvoreno;
  // lista se mijenja nakon dodavanja; računaju se samo odjeli koji su još u njoj
  const izabrani = odjeli.filter((o) => oznaceni.has(o.id)).map((o) => o.id);
  const svi = izabrani.length === odjeli.length;
  const okreni = (id: string) => setOznaceni((p) => {
    const n = new Set(p);
    if (!n.delete(id)) n.add(id);
    return n;
  });

  return (
    <section className="mt-6 print:hidden">
      <button type="button" aria-expanded={vidljivo} onClick={() => setRucno(!vidljivo)}
        className="text-sm font-medium text-gray-600 dark:text-gray-300 hover:underline">
        {vidljivo ? "▾" : "▸"} Nisu u planu za sječu {godinaSjece(godina)} ({odjeli.length})
      </button>
      {vidljivo && (
        <div className="mt-2 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
          <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-4 py-2.5">
            <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-200">
              <input type="checkbox" className="h-4 w-4 accent-green-700" checked={svi}
                onChange={() => setOznaceni(svi ? new Set() : new Set(odjeli.map((o) => o.id)))} />
              Označi sve
            </label>
            <button type="button" disabled={snima || izabrani.length === 0}
              onClick={async () => { if (await onDodaj(izabrani)) setOznaceni(new Set()); }}
              className="ml-auto rounded-lg bg-green-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-40">
              {snima ? "Snimam…" : `Dodaj u plan${izabrani.length ? ` (${izabrani.length})` : ""}`}
            </button>
          </div>
          <ul className="grid max-h-[26rem] gap-px overflow-y-auto bg-gray-100 dark:bg-gray-800 sm:grid-cols-2 xl:grid-cols-3">
            {odjeli.map((o) => {
              // i kasniji planovi, da se isti odjel ne planira dva puta
              const planovi = planoviOdjela(o).map(godinaSjece);
              return (
                <li key={o.id} className="bg-white dark:bg-gray-900">
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-sm hover:bg-green-50/60 dark:hover:bg-green-950/30">
                    <input type="checkbox" className="h-4 w-4 flex-shrink-0 accent-green-700" checked={oznaceni.has(o.id)} onChange={() => okreni(o.id)} />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-gray-900 dark:text-gray-100">{o.gj} / {o.broj}</span>
                      <span className="block text-xs tabular-nums text-gray-500 dark:text-gray-400">
                        {fmtFiksno(Number(o.povrsina) || 0, 2)} ha{planovi.length ? ` · u planu za sječu ${planovi.join(", ")}` : ""}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
