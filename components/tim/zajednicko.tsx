"use client";
import type { ReactNode } from "react";
import { praznik } from "@/lib/praznici";
import { localDateStr } from "@/lib/format";

const DAN_KRATKO = ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"] as const;

const danUSedmici = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return DAN_KRATKO[new Date(y, m - 1, d).getDay()];
};

/** "2026-12-21" → "Pon 21." */
export const danKratko = (iso: string) => `${danUSedmici(iso)} ${Number(iso.slice(8, 10))}.`;

/** Dan koji se prvo prikazuje: danas ako je u sedmici, inače zadnji prošli */
export const zadaniDan = (datumi: readonly string[]) => {
  const danas = localDateStr();
  return datumi.includes(danas) ? danas : datumi.filter((d) => d < danas).at(-1) ?? datumi[0] ?? danas;
};

export interface Clan { id: string; ime: string }

const kartica = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900";
const zaglavlje = "text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400";

function Avatar({ ime }: { ime: string }) {
  const slova = ime.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span aria-hidden className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-green-100 dark:bg-green-900/60 text-[11px] font-bold text-green-800 dark:text-green-200">
      {slova}
    </span>
  );
}

function IzborDana({ datumi, dan, onDan }: { datumi: readonly string[]; dan: string; onDan: (d: string) => void }) {
  const danas = localDateStr();
  return (
    <div role="group" aria-label="Dan" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${datumi.length}, minmax(0, 1fr))` }}>
      {datumi.map((d) => (
        <button key={d} type="button" aria-pressed={d === dan} onClick={() => onDan(d)}
          className={`rounded-xl border py-1.5 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
            d === dan
              ? "border-green-800 dark:border-green-400 bg-green-800 text-white"
              : "border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100"
          }`}>
          <span className={`block text-[11px] ${d === dan ? "text-white/80" : "text-gray-500 dark:text-gray-400"}`}>{danUSedmici(d)}</span>
          <b className="text-base">{Number(d.slice(8, 10))}</b>
          <span aria-hidden className={`mx-auto mt-0.5 block h-1 w-1 rounded-full ${d === danas ? "bg-zig-600" : praznik(d) ? "bg-rose-400" : "bg-transparent"}`} />
        </button>
      ))}
    </div>
  );
}

/** Telefon: jedan dan, oni bez upisa na vrhu */
export function DnevniPregled({ clanovi, datumi, dan, onDan, sazetak, onClan }: {
  clanovi: readonly Clan[];
  datumi: readonly string[];
  dan: string;
  onDan: (d: string) => void;
  /** null = za taj dan nema upisa */
  sazetak: (id: string) => string | null;
  onClan: (c: Clan) => void;
}) {
  const ceka = clanovi.filter((c) => sazetak(c.id) === null);
  const upisani = clanovi.filter((c) => sazetak(c.id) !== null);
  const naziv = praznik(dan);
  return (
    <div className="space-y-3">
      <IzborDana datumi={datumi} dan={dan} onDan={onDan} />
      <div className={`${kartica} flex items-center justify-between gap-3 px-4 py-3`}>
        <div>
          <b className="block text-2xl text-gray-900 dark:text-gray-50">{upisani.length} od {clanovi.length}</b>
          <span className="text-[13px] text-gray-500 dark:text-gray-400">upisano {dan === localDateStr() ? "danas" : danKratko(dan)}{naziv ? ` · ${naziv}` : ""}</span>
        </div>
        <div className="flex max-w-[45%] flex-wrap justify-end gap-1" aria-hidden>
          {clanovi.map((c) => <span key={c.id} className={`h-2 w-5 rounded-full ${sazetak(c.id) !== null ? "bg-green-700" : "bg-gray-200 dark:bg-gray-700"}`} />)}
        </div>
      </div>
      {([["Čeka upis", ceka], ["Upisano", upisani]] as const).map(([naslov, lista]) => lista.length > 0 && (
        <section key={naslov}>
          <h3 className={`mb-1.5 px-1 ${zaglavlje}`}>{naslov}</h3>
          <ul className={`${kartica} divide-y divide-gray-100 dark:divide-gray-800 overflow-hidden`}>
            {lista.map((c) => {
              const s = sazetak(c.id);
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => onClan(c)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
                    <Avatar ime={c.ime} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-gray-900 dark:text-gray-50">{c.ime}</span>
                      <span className="block truncate text-[13px] text-gray-500 dark:text-gray-400">{s ?? "nije upisano"}</span>
                    </span>
                    {s !== null
                      ? <span aria-hidden className="font-bold text-green-700 dark:text-green-400">✓</span>
                      : <span className="rounded-lg bg-zig-50 dark:bg-zig-950 px-3 py-1.5 text-[13px] font-bold text-zig-700 dark:text-zig-300">Upiši</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Računar: članovi × dani sedmice */
export function SedmicnaMreza({ naslov, clanovi, datumi, dan, onDan, celija, zbirovi }: {
  naslov: string;
  clanovi: readonly Clan[];
  datumi: readonly string[];
  dan: string;
  onDan: (d: string) => void;
  celija: (c: Clan, d: string) => ReactNode;
  zbirovi: { naslovi: readonly string[]; red: (id: string) => readonly ReactNode[]; ukupno: readonly ReactNode[] };
}) {
  const danas = localDateStr();
  const broj = "border-l border-gray-100 dark:border-gray-800 px-2 text-right font-bold text-gray-900 dark:text-gray-100 tabular-nums";
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm">
      <table className="w-full min-w-[680px] table-fixed border-collapse text-[13px]">
        <thead className="bg-gray-50 dark:bg-gray-800/60">
          <tr>
            <th scope="col" className={`w-36 lg:w-44 px-3 py-2.5 text-left ${zaglavlje}`}>{naslov}</th>
            {datumi.map((d) => (
              <th key={d} scope="col" className="border-l border-gray-200 dark:border-gray-800 px-1">
                <button type="button" onClick={() => onDan(d)} aria-pressed={d === dan} title="Odaberi dan za upis svima"
                  className={`w-full rounded-md py-1.5 text-[11.5px] font-semibold uppercase tracking-wide ${
                    d === danas ? "text-zig-700 dark:text-zig-400" : praznik(d) ? "text-rose-600 dark:text-rose-400" : "text-gray-500 dark:text-gray-400"
                  } ${d === dan ? "bg-gray-200/70 dark:bg-gray-700/70" : ""}`}>
                  {danKratko(d)}{d === danas ? " · danas" : ""}
                </button>
              </th>
            ))}
            {zbirovi.naslovi.map((t) => <th key={t} scope="col" className={`w-14 lg:w-16 border-l border-gray-200 dark:border-gray-800 px-2 text-right ${zaglavlje}`}>{t}</th>)}
          </tr>
        </thead>
        <tbody>
          {clanovi.map((c) => (
            <tr key={c.id} className="border-t border-gray-100 dark:border-gray-800">
              <th scope="row" className="px-3 py-2 text-left font-semibold text-gray-900 dark:text-gray-50">
                <span className="flex items-center gap-2"><Avatar ime={c.ime} /><span className="line-clamp-2" title={c.ime}>{c.ime}</span></span>
              </th>
              {datumi.map((d) => <td key={d} className="border-l border-gray-100 dark:border-gray-800 p-1 align-top">{celija(c, d)}</td>)}
              {zbirovi.red(c.id).map((z, i) => <td key={i} className={broj}>{z}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 font-bold text-gray-900 dark:text-gray-50">
            <th scope="row" colSpan={datumi.length + 1} className="px-3 py-2.5 text-left">Ukupno</th>
            {zbirovi.ukupno.map((z, i) => <td key={i} className="px-2 text-right tabular-nums">{z}</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export const celijaStil = "flex h-14 w-full flex-col justify-center rounded-lg px-1.5 lg:px-2 text-left leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600";

export function PraznaCelija({ d, opis, onClick }: { d: string; opis: string; onClick: () => void }) {
  const danas = localDateStr();
  const buduci = d > danas;
  const naziv = praznik(d);
  const stil = naziv
    ? "border border-dashed border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-[12px]"
    : buduci
      ? "border border-transparent text-transparent hover:text-gray-400 focus-visible:text-gray-400 bg-[repeating-linear-gradient(135deg,var(--color-gray-100)_0_6px,transparent_6px_12px)] dark:bg-[repeating-linear-gradient(135deg,var(--color-gray-800)_0_6px,transparent_6px_12px)] text-lg"
      : d === danas
        ? "border border-dashed border-zig-600 bg-zig-50/60 dark:bg-zig-950/40 text-zig-700 dark:text-zig-300 text-lg"
        : "border border-dashed border-amber-400 bg-amber-50/60 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 text-lg";
  return (
    <button type="button" onClick={onClick} aria-label={`${opis}: ${naziv ?? (buduci ? "planiraj" : "nije upisano, upiši")}`}
      title={naziv ?? undefined} className={`${celijaStil} items-center font-bold ${stil}`}>
      {naziv ? "Praznik" : "+"}
    </button>
  );
}

export function UpisSvima<V extends string>({ broj, dan, opcije, onIzbor, disabled }: {
  broj: number;
  dan: string;
  opcije: readonly { v: V; label: string; badge: string }[];
  onIzbor: (v: V) => void;
  disabled?: boolean;
}) {
  return (
    <div className="print:hidden flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-gray-300 dark:border-gray-700 px-3 py-2.5">
      <span className="text-[13px] font-bold text-green-800 dark:text-green-300">Upiši svima koji čekaju ({broj}) · {danKratko(dan)}:</span>
      {opcije.map((o) => (
        <button key={o.v} type="button" disabled={disabled} onClick={() => onIzbor(o.v)}
          className={`rounded-full px-3 py-1 text-[13px] font-semibold disabled:opacity-50 ${o.badge}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
