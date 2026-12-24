"use client";
import { useEffect, useState } from "react";
import type { Korisnik, Odjel } from "@/lib/types";
import { getUcinakPoOdjelima, upisiUPlan } from "@/lib/db";
import { porukaGreske } from "@/lib/zakljucavanje";
import { fmtFiksno, localDateStr, parseDecimal, parseM3 } from "@/lib/format";
import { godinaSjece, odjelZaGodinu, ostatakPlana, projektantOdjela, type StavkaPlana } from "@/lib/plan-sjece";

type Polja = { ha: string; cet: string; lis: string };
const uPolje = (n: number) => String(n).replace(".", ",");
const INPUT = "w-24 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2 py-1 text-right text-sm tabular-nums text-gray-900 dark:text-gray-100";

/** Ostatak nezavršenih odjela prelazi u novi plan; prošla godina ostaje zapisana kakva jeste */
export function PrenosNezavrsenih({ odjeli, projektanti, stara, godina, onSnimljeno }: {
  odjeli: readonly Odjel[];
  projektanti: readonly Korisnik[];
  stara: ReadonlyMap<string, string>;
  godina: number;
  onSnimljeno: (poruka: string) => Promise<void>;
}) {
  const prosla = godina - 1;
  const [doznaceno, setDoznaceno] = useState<Record<string, number> | null>(null);
  const [izmjene, setIzmjene] = useState<Record<string, Partial<Polja>>>({});
  const [oznaceni, setOznaceni] = useState<ReadonlySet<string>>(new Set());
  const [snima, setSnima] = useState(false);
  const [greska, setGreska] = useState("");

  // lista se pravi pri svakom crtanju stranice; ponovo se čita tek kad se promijeni njen sadržaj
  const [izvor, setIzvor] = useState(odjeli);
  if (izvor !== odjeli && (izvor.length !== odjeli.length || izvor.some((o, i) => o !== odjeli[i]))) setIzvor(odjeli);
  useEffect(() => {
    let otkazano = false;
    getUcinakPoOdjelima(izvor.map((odjel) => ({ odjel, godina: prosla })))
      .then((u) => { if (!otkazano) setDoznaceno(Object.fromEntries(Object.entries(u).map(([id, x]) => [id, x.ha]))); })
      .catch(() => { if (!otkazano) setGreska("Doznačena površina nije učitana. Provjeri internet i osvježi stranicu."); });
    return () => { otkazano = true; };
  }, [izvor, prosla]);

  if (!doznaceno) return <p role={greska ? "alert" : undefined} className={`mb-6 text-sm ${greska ? "text-red-700 dark:text-red-300" : "text-gray-400"}`}>{greska || "Računam ostatak…"}</p>;

  const redovi = odjeli.map((o) => {
    const s = odjelZaGodinu(o, prosla);
    const uradjeno = doznaceno[o.id] ?? 0;
    const ost = ostatakPlana(s, uradjeno);
    const polja: Polja = { ha: uPolje(ost.ha), cet: uPolje(ost.cet), lis: uPolje(ost.lis), ...izmjene[o.id] };
    const projektant = projektanti.find((k) => k.id === projektantOdjela(o, prosla, stara)) ?? null;
    const ha = parseDecimal(polja.ha), cet = parseM3(polja.cet), lis = parseM3(polja.lis);
    const neispravan = [ha, cet, lis].some((n) => Number.isNaN(n)) || (!s.doznaceno && !ha);
    const stavka: StavkaPlana = {
      id: o.id,
      polja: {
        povrsina: ha ?? 0, plan_cet: cet ?? 0, plan_lis: lis ?? 0,
        doznaceno: s.doznaceno, vlakeProjektovane: s.vlakeProjektovane,
        projektantId: projektant?.id ?? null, prenesenoIz: prosla, prenesenoDana: localDateStr(),
      },
    };
    return { o, s, uradjeno, ost, polja, projektant, neispravan, stavka };
  });
  const izabrani = redovi.filter((r) => oznaceni.has(r.o.id));
  const neispravni = izabrani.filter((r) => r.neispravan);
  const svi = izabrani.length === redovi.length;

  const okreni = (id: string) => setOznaceni((p) => {
    const n = new Set(p);
    if (!n.delete(id)) n.add(id);
    return n;
  });

  async function prenesi() {
    setSnima(true);
    setGreska("");
    try {
      await upisiUPlan(godina, izabrani.map((r) => r.stavka));
      await onSnimljeno(`U plan za sječu ${godinaSjece(godina)} preneseno odjela: ${izabrani.length}. Plan za ${godinaSjece(prosla)} nije mijenjan.`);
      setOznaceni(new Set());
    } catch (e) {
      setGreska(porukaGreske(e, "Prenos nije uspio i ništa nije promijenjeno. Provjeri internet i pokušaj ponovo."));
    } finally {
      setSnima(false);
    }
  }

  const td = "px-3 py-2.5";
  return (
    <section className="mb-6 overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm print:hidden">
      <div className="border-b border-gray-200 dark:border-gray-700 px-5 py-4">
        <h2 className="text-base font-bold text-gray-900 dark:text-gray-50">Nezavršeni iz sječe {godinaSjece(prosla)}</h2>
        <p className="mt-0.5 text-[13px] text-gray-500 dark:text-gray-400">
          U novi plan ide samo ostatak, izračunat iz unosa do sada. Ako se u starom planu još radi, prenesi odjel kad završi ili ispravi brojke.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800 text-[11px] uppercase tracking-wide text-gray-500 dark:text-gray-400">
            <tr>
              <th className={`${td} w-10`}>
                <input type="checkbox" aria-label="Označi sve" className="h-4 w-4 accent-green-700" checked={svi}
                  onChange={() => setOznaceni(svi ? new Set() : new Set(redovi.map((r) => r.o.id)))} />
              </th>
              <th className={`${td} text-left`}>Odjel</th>
              <th className={`${td} text-right`}>Doznačeno</th>
              <th className={`${td} text-right`}>Ostaje ha</th>
              <th className={`${td} text-right`}>Četinari m³</th>
              <th className={`${td} text-right`}>Lišćari m³</th>
              <th className={`${td} text-left`}>Projektant</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-gray-800 dark:text-gray-100">
            {redovi.map(({ o, s, uradjeno, ost, polja, projektant, neispravan }) => {
              const oznacen = oznaceni.has(o.id);
              const naziv = `${o.gj} / ${o.broj}`;
              const napomena = s.doznaceno ? "ostale su samo vlake"
                : ost.ha === 0 ? `doznačeno cijelo — možda samo fali kvačica u planu ${godinaSjece(prosla)}`
                : uradjeno > 0 && s.real_cet + s.real_lis === 0 && s.plan_cet + s.plan_lis > 0 ? "realizacija m³ nije upisana, pa je m³ cijeli plan"
                : s.vlakeProjektovane ? "vlake su završene" : "";
              return (
                <tr key={o.id} className={oznacen ? "bg-green-50/60 dark:bg-green-950/30" : ""}>
                  <td className={`${td} text-center`}>
                    <input type="checkbox" aria-label={`Prenesi ${naziv}`} className="h-4 w-4 accent-green-700" checked={oznacen} onChange={() => okreni(o.id)} />
                  </td>
                  <td className={td}>
                    <span className="font-semibold">{naziv}</span>
                    {napomena && <span className="block text-xs text-amber-700 dark:text-amber-400">{napomena}</span>}
                  </td>
                  <td className={`${td} text-right tabular-nums whitespace-nowrap`}>{fmtFiksno(uradjeno, 2)} od {fmtFiksno(s.povrsina, 2)} ha</td>
                  {([["ha", "ostaje ha"], ["cet", "četinari m³"], ["lis", "lišćari m³"]] as const).map(([k, opis]) => (
                    <td key={k} className={`${td} text-right`}>
                      <input type="text" inputMode="decimal" aria-label={`${naziv}, ${opis}`} value={polja[k]}
                        onChange={(e) => setIzmjene((p) => ({ ...p, [o.id]: { ...p[o.id], [k]: e.target.value } }))}
                        className={`${INPUT} ${oznacen && neispravan && k === "ha" ? "border-red-500 dark:border-red-500" : ""}`} />
                    </td>
                  ))}
                  <td className={`${td} whitespace-nowrap`}>{projektant ? projektant.fullName || projektant.ime : <span className="text-gray-400">nije dodijeljen</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 dark:border-gray-700 px-5 py-3">
        <p role={greska || neispravni.length ? "alert" : undefined} className={`text-[13px] ${greska || neispravni.length ? "text-red-700 dark:text-red-300" : "text-gray-500 dark:text-gray-400"}`}>
          {greska || (neispravni.length ? `Upiši ispravan ostatak za: ${neispravni.map((r) => `${r.o.gj} / ${r.o.broj}`).join(", ")}.` : `Plan za sječu ${godinaSjece(prosla)} se ne mijenja.`)}
        </p>
        <button type="button" onClick={prenesi} disabled={snima || izabrani.length === 0 || neispravni.length > 0}
          className="rounded-lg bg-green-700 px-5 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-40">
          {snima ? "Prenosim…" : `Prenesi u sječu ${godinaSjece(godina)} (${izabrani.length})`}
        </button>
      </div>
    </section>
  );
}
