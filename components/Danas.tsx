"use client";
import { useState } from "react";
import type { UnosRada } from "@/lib/types";
import { useBrziUnos } from "@/context/BrziUnosContext";
import { VRSTA, vrsta as stilVrste } from "@/lib/vrste";
import { fmtBroj, ucinakLabel } from "@/lib/sihtarica";
import { prijedlogIzZadnjeg, ponedjeljakSedmice } from "@/lib/brzi-unos";
import { jeAktuelan } from "@/lib/recent";
import { jeNedjelja, jeRadniDan, jeVikend, praznik } from "@/lib/praznici";
import { localDateStr } from "@/lib/format";
import { OdjelPlocica } from "@/components/OdjelPlocica";
import { Icon } from "@/components/Icon";

const DANI = ["ned", "pon", "uto", "sri", "čet", "pet", "sub"] as const;
const kartica = "rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm";

/** Stanje današnjeg dana: upisano ili velika tipka za upis, s prijedlogom iz zadnjeg rada */
export function DanasUpis({ unosi }: { unosi: UnosRada[] | null }) {
  const { otvori } = useBrziUnos();
  if (!unosi) return <div className="h-44 rounded-2xl bg-gray-200/70 dark:bg-gray-800/70 animate-pulse" aria-hidden />;

  const danas = localDateStr();
  const dnevni = unosi.filter((u) => u.datum.slice(0, 10) === danas);
  const nedjelja = jeNedjelja(danas);
  const neradni = praznik(danas) ?? (jeVikend(danas) ? (nedjelja ? "Nedjelja" : "Subota") : null);
  const prijedlog = prijedlogIzZadnjeg(unosi, danas);
  // završen odjel iz prošlog plana se ne predlaže, kao ni u brzom unosu
  const zadnjiOdjel = prijedlog && unosi.find((u) => u.odjelId === prijedlog.odjelId && u.odjel)?.odjel;
  const odjel = zadnjiOdjel && jeAktuelan(zadnjiOdjel, danas) ? zadnjiOdjel : null;
  // uz doznaku/vlaku isti dan smije još rada; uz ostalo ne
  const mozeJos = dnevni.length > 0 && dnevni.every((u) => u.vrsta === "DOZNAKA" || u.vrsta === "VLAKA");

  return (
    <section aria-label="Današnji upis" className={`${kartica} p-4`}>
      {dnevni.length > 0 ? (
        <>
          <p className="text-xs font-bold uppercase tracking-wider text-green-700 dark:text-green-400">✓ Danas je upisano</p>
          <ul className="mt-3 space-y-2">
            {dnevni.map((u) => (
              <li key={u.id} className="flex items-center gap-3">
                {u.odjel
                  ? <OdjelPlocica broj={u.odjel.broj} gj={u.odjel.gj} mala />
                  : <span aria-hidden className={`h-11 w-12 flex-shrink-0 rounded-md ${stilVrste(u.vrsta).badge}`} />}
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 dark:text-gray-50">{stilVrste(u.vrsta).label}</p>
                  {ucinakLabel(u) && <p className="text-[13px] text-gray-500 dark:text-gray-400">{ucinakLabel(u)}</p>}
                </div>
              </li>
            ))}
          </ul>
          {mozeJos && !nedjelja && (
            <button type="button" onClick={() => otvori()} className="mt-3 w-full rounded-xl border border-gray-300 dark:border-gray-700 py-2.5 text-sm font-bold text-green-800 dark:text-green-400">
              + Dodaj još jedan odjel
            </button>
          )}
        </>
      ) : (
        <>
          <p className={`text-xs font-bold uppercase tracking-wider ${neradni ? "text-gray-500 dark:text-gray-400" : "text-zig-700 dark:text-zig-400"}`}>
            {neradni ? `${neradni} — neradni dan` : "Danas još nije upisano"}
          </p>
          {nedjelja ? (
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Nedjeljom se ne upisuje. Odmori.</p>
          ) : (
            <>
              {prijedlog && !neradni && (
                <div className="mt-3 flex items-center gap-3">
                  {odjel && <OdjelPlocica broj={odjel.broj} gj={odjel.gj} />}
                  <div className="min-w-0">
                    <p className="text-lg font-bold text-gray-900 dark:text-gray-50">{VRSTA[prijedlog.vrsta].label}</p>
                    <p className="text-[13px] text-gray-500 dark:text-gray-400">kao zadnji put</p>
                  </div>
                </div>
              )}
              <button type="button" onClick={() => otvori()}
                className="tema-upis mt-3 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-zig-600 text-base font-bold text-white hover:bg-zig-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-zig-600 focus-visible:ring-offset-2">
                <Icon name="plus" className="h-5 w-5" strokeWidth={2.6} />
                {neradni ? "Upiši ako je rađeno" : "Upiši današnji dan"}
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** Pon–Pet (subota samo ako ima unos); dodir na dan otvara upis za taj dan */
export function SedmicaTraka({ unosi }: { unosi: UnosRada[] | null }) {
  const { otvori } = useBrziUnos();
  const danas = localDateStr();
  const pon = ponedjeljakSedmice(new Date());
  const upisani = new Set((unosi ?? []).map((u) => u.datum.slice(0, 10)));
  const dani = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(pon.getFullYear(), pon.getMonth(), pon.getDate() + i);
    return { d, iso: localDateStr(d) };
  }).filter((x, i) => i < 5 || upisani.has(x.iso));

  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${dani.length}, minmax(0, 1fr))` }}>
      {dani.map(({ d, iso }) => {
        const ima = upisani.has(iso);
        const jeDanas = iso === danas;
        const buduci = iso > danas;
        const tacka = ima ? "bg-green-600" : praznik(iso) ? "bg-rose-400" : jeDanas ? "bg-zig-600" : !buduci && jeRadniDan(iso) && unosi ? "bg-amber-500" : "bg-gray-300 dark:bg-gray-700";
        return (
          <button key={iso} type="button" disabled={buduci} onClick={() => otvori(iso)}
            aria-label={`${DANI[d.getDay()]} ${d.getDate()}. ${ima ? "upisano" : "nije upisano"}`}
            className={`${kartica} flex flex-col items-center gap-0.5 py-2 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${jeDanas ? "!border-2 !border-zig-600" : ""}`}>
            <span className="text-[11px] text-gray-500 dark:text-gray-400">{DANI[d.getDay()]}</span>
            <b className="text-[17px] text-gray-900 dark:text-gray-50">{d.getDate()}</b>
            <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${tacka}`} />
          </button>
        );
      })}
    </div>
  );
}

export interface ZbirUcinka {
  ha: number;
  stabala: number;
  km: number;
  radniDani: number;
  godisnji: number;
  bolovanje: number;
}

/** Zbir ove sedmice iz unosa (mjesečni stiže gotov iz rezimea) */
function zbirSedmice(unosi: readonly UnosRada[]): ZbirUcinka {
  const od = localDateStr(ponedjeljakSedmice(new Date()));
  const dani = { radni: new Set<string>(), go: new Set<string>(), bol: new Set<string>() };
  const z: ZbirUcinka = { ha: 0, stabala: 0, km: 0, radniDani: 0, godisnji: 0, bolovanje: 0 };
  for (const u of unosi) {
    const d = u.datum.slice(0, 10);
    if (d < od) continue;
    if (u.vrsta === "DOZNAKA") { z.ha += Number(u.hektari) || 0; z.stabala += Number(u.brojStabala) || 0; }
    if (u.vrsta === "VLAKA") z.km += Number(u.kilometri) || 0;
    if (u.vrsta === "GODISNJI") dani.go.add(d);
    else if (u.vrsta === "BOLOVANJE") dani.bol.add(d);
    else if (["DOZNAKA", "VLAKA", "TEREN", "KANCELARIJA"].includes(u.vrsta)) dani.radni.add(d);
  }
  return { ...z, radniDani: dani.radni.size, godisnji: dani.go.size, bolovanje: dani.bol.size };
}

/** Hektari, stabla i vlake — sedmica ili mjesec */
export function ZbirKartica({ unosi, mjesec }: { unosi: UnosRada[] | null; mjesec: ZbirUcinka | null }) {
  const [period, setPeriod] = useState<"sedmica" | "mjesec">("mjesec");
  const z = period === "mjesec" ? mjesec : unosi ? zbirSedmice(unosi) : null;
  const seg = (on: boolean) => `rounded-lg px-4 py-1.5 text-[13px] font-semibold transition-colors ${
    on ? "bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-50 shadow-sm" : "text-gray-500 dark:text-gray-400"
  }`;
  const stavke: readonly [string, string][] = z
    ? [[fmtBroj(z.ha, 1), "ha doznake"], [fmtBroj(z.stabala, 0), "stabala"], [fmtBroj(z.km, 1), "km vlake"]]
    : [];

  return (
    <section aria-label="Moj učinak" className={`${kartica} p-4`}>
      <div role="group" aria-label="Period" className="inline-flex gap-1 rounded-xl bg-gray-100 dark:bg-gray-800 p-1">
        {(["sedmica", "mjesec"] as const).map((p) => (
          <button key={p} type="button" aria-pressed={period === p} onClick={() => setPeriod(p)} className={seg(period === p)}>
            {p === "sedmica" ? "Sedmica" : "Mjesec"}
          </button>
        ))}
      </div>
      {z ? (
        <>
          <dl className="mt-3 grid grid-cols-[1fr_1.2fr_1fr] divide-x divide-gray-200 dark:divide-gray-800">
            {stavke.map(([v, l]) => (
              <div key={l} className="flex flex-col-reverse px-3 first:pl-0">
                <dt className="text-xs text-gray-500 dark:text-gray-400">{l}</dt>
                <dd className="text-3xl font-bold leading-tight tracking-tight text-gray-900 dark:text-gray-50">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 border-t border-gray-100 dark:border-gray-800 pt-2.5 text-[13px] text-gray-500 dark:text-gray-400">
            <b className="text-gray-800 dark:text-gray-100">{z.radniDani}</b> radnih dana
            {(z.godisnji > 0 || z.bolovanje > 0) && <> · GO {z.godisnji} · bolovanje {z.bolovanje}</>}
          </p>
        </>
      ) : (
        <div className="mt-3 h-20 rounded-xl bg-gray-200/70 dark:bg-gray-800/70 animate-pulse" aria-hidden />
      )}
    </section>
  );
}
