"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useGodinaPlana } from "@/context/GodinaPlanaContext";
import { getOdjeli } from "@/lib/db";
import { EVIDENCIJA_OD } from "@/lib/godine";
import { godinaSjece, jeUPlanu, PLAN_UNAPRIJED } from "@/lib/plan-sjece";
import type { Odjel } from "@/lib/types";

/** Naredna, tekuća i prošla godina su dugmad; kasnije i starije biraju se iz liste */
export function IzborGodine() {
  const { session, sumarijaId } = useAuth();
  const { godina, tekuca, setGodina, brava } = useGodinaPlana();
  const path = usePathname();
  const [odjeli, setOdjeli] = useState<Odjel[]>([]);

  // broj odjela uz kasnije godine; čita se ponovo kad se promijeni godina ili podtab
  useEffect(() => {
    if (!session) return;
    let otkazano = false;
    getOdjeli().then((o) => { if (!otkazano) setOdjeli(o); }).catch(() => {});
    return () => { otkazano = true; };
  }, [session, sumarijaId, godina, path]);

  // Prije prijave se ne crta: stranica izgrađena prošle godine nosila bi stare godine u HTML-u
  if (!session) return null;
  const dugmad = [tekuca + 1, tekuca, tekuca - 1].filter((g) => g >= EVIDENCIJA_OD);
  const kasnije = Array.from({ length: PLAN_UNAPRIJED - 1 }, (_, i) => tekuca + 2 + i);
  const starije = Array.from({ length: Math.max(0, tekuca - 1 - EVIDENCIJA_OD) }, (_, i) => tekuca - 2 - i);
  const faza = (g: number) => (g > tekuca ? "u pripremi" : g === tekuca ? "u toku" : brava(g) ? "zaključano" : "arhiva");
  const brojOdjela = (g: number) => odjeli.filter((o) => jeUPlanu(o, g, tekuca)).length;

  return (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <ListaGodina naziv="Kasnije godine…" godine={kasnije} godina={godina} onIzbor={setGodina}
        opis={(g) => { const n = brojOdjela(g); return n ? ` (odjela: ${n})` : ""; }} />
      <div role="group" aria-label="Godina plana" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-gray-100 dark:bg-gray-800 p-1">
        {dugmad.map((g) => {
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
      <ListaGodina naziv="Starije godine…" godine={starije} godina={godina} onIzbor={setGodina} />
    </div>
  );
}

function ListaGodina({ naziv, godine, godina, onIzbor, opis }: {
  naziv: string;
  godine: readonly number[];
  godina: number;
  onIzbor: (g: number) => void;
  opis?: (g: number) => string;
}) {
  if (godine.length === 0) return null;
  const aktivna = godine.includes(godina);
  return (
    <select aria-label={naziv.replace("…", "")} value={aktivna ? godina : ""}
      onChange={(e) => { if (e.target.value) onIzbor(Number(e.target.value)); }}
      className={`rounded-lg border px-2.5 py-2.5 text-sm ${
        aktivna
          ? "border-green-700 bg-green-700 font-bold text-white"
          : "border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
      }`}>
      <option value="" className="bg-white text-gray-900">{naziv}</option>
      {godine.map((g) => <option key={g} value={g} className="bg-white text-gray-900">Sječa {godinaSjece(g)} · doznaka {g}{opis?.(g)}</option>)}
    </select>
  );
}
