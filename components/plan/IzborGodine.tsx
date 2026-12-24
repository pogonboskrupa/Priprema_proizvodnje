"use client";
import { useAuth } from "@/context/AuthContext";
import { useGodinaPlana } from "@/context/GodinaPlanaContext";
import { godineEvidencije } from "@/lib/godine";
import { godinaSjece } from "@/lib/plan-sjece";

/** Naredna, tekuća i prošla godina kao dugmad; starije u padajućoj listi */
const NA_DUGMADIMA = 3;

export function IzborGodine() {
  const { session } = useAuth();
  const { godina, tekuca, setGodina, brava } = useGodinaPlana();
  // Prije prijave se ne crta: stranica izgrađena prošle godine nosila bi stare godine u HTML-u
  if (!session) return null;
  const godine = godineEvidencije({ iSljedeca: true });
  const starije = godine.slice(NA_DUGMADIMA);
  const faza = (g: number) => (g > tekuca ? "u pripremi" : g === tekuca ? "u toku" : brava(g) ? "zaključano" : "arhiva");

  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <div role="group" aria-label="Godina plana" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-gray-100 dark:bg-gray-800 p-1">
        {godine.slice(0, NA_DUGMADIMA).map((g) => {
          const aktivna = g === godina;
          return (
            <button key={g} type="button" aria-pressed={aktivna} onClick={() => setGodina(g)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-left leading-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
                aktivna ? "bg-green-700 text-white shadow-sm" : "text-gray-700 dark:text-gray-200 hover:bg-white/70 dark:hover:bg-gray-900/60"
              }`}>
              <span className="block text-sm font-bold">Sječa {godinaSjece(g)}</span>
              <span className={`block text-[11px] ${aktivna ? "text-white/80" : "text-gray-500 dark:text-gray-400"}`}>doznaka {g} · {faza(g)}</span>
            </button>
          );
        })}
      </div>
      {starije.length > 0 && (
        <select aria-label="Starije godine" value={starije.includes(godina) ? godina : ""}
          onChange={(e) => { if (e.target.value) setGodina(Number(e.target.value)); }}
          className="rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-2.5 py-2 text-sm text-gray-900 dark:text-gray-100">
          <option value="">Starije…</option>
          {starije.map((g) => <option key={g} value={g}>Sječa {godinaSjece(g)}</option>)}
        </select>
      )}
    </div>
  );
}
