import Link from "next/link";
import type { OdjelMjesecRezime } from "@/lib/db";
import { fmtBroj } from "@/lib/sihtarica";
import { vrsta } from "@/lib/vrste";
import { Icon } from "@/components/Icon";
import { OdjelPlocica } from "@/components/OdjelPlocica";
import { SectionTitle } from "@/components/pregled/zajednicko";

export function AktivnostPoOdjelima({ odjeli, naslov, meta }: { odjeli: OdjelMjesecRezime[]; naslov: string; meta: string }) {
  if (odjeli.length === 0) return null;
  return (
    <section aria-labelledby="odjeli-naslov">
      <SectionTitle id="odjeli-naslov" title={naslov} meta={meta} />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
        {odjeli.map((o) => <OdjelCard key={o.odjelId} odjel={o} />)}
        <UkupnoOdjeliCard odjeli={odjeli} />
      </div>
    </section>
  );
}

function OdjelCard({ odjel }: { odjel: OdjelMjesecRezime }) {
  return (
    <Link href={`/odjel/?id=${encodeURIComponent(odjel.odjelId)}`}
      className="group rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3 flex flex-col gap-2 shadow-sm hover:border-green-600/60 hover:shadow transition focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600"
      aria-label={`Pregled odjela ${odjel.gj} / ${odjel.broj}`}>
      <div className="flex items-start gap-1 min-w-0">
        <div className="min-w-0 flex-1">
          <OdjelPlocica broj={odjel.broj} gj={odjel.gj} mala />
        </div>
        <Icon name="arrow" className="mt-0.5 w-3.5 h-3.5 flex-shrink-0 text-gray-300 dark:text-gray-600 group-hover:text-green-700 dark:group-hover:text-green-400 transition-colors" />
      </div>
      <div className="flex flex-wrap gap-1">
        {odjel.vrste.map((v) => {
          const s = vrsta(v);
          return <span key={v} className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${s.badge}`}>{s.abbr}</span>;
        })}
      </div>
      <div className="text-[11px] text-gray-500 dark:text-gray-400 space-y-0.5 tabular-nums">
        {odjel.ha > 0 && <div className="text-[13px] font-semibold text-gray-800 dark:text-gray-100">{fmtBroj(odjel.ha)} ha</div>}
        {odjel.stabala > 0 && <div>{fmtBroj(odjel.stabala, 0)} st</div>}
        {odjel.km > 0 && <div>{fmtBroj(odjel.km)} km</div>}
        <div className="text-gray-400 dark:text-gray-500">{odjel.dani} {odjel.dani === 1 ? "dan" : "dana"} rada</div>
      </div>
    </Link>
  );
}

function UkupnoOdjeliCard({ odjeli }: { odjeli: OdjelMjesecRezime[] }) {
  const ha = odjeli.reduce((s, o) => s + o.ha, 0);
  const stabala = odjeli.reduce((s, o) => s + o.stabala, 0);
  const km = odjeli.reduce((s, o) => s + o.km, 0);
  return (
    <div className="rounded-2xl border border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-950/60 p-3 flex flex-col gap-2">
      <div>
        <div className="text-[10px] text-green-700 dark:text-green-400 leading-snug">{odjeli.length} {odjeli.length === 1 ? "odjel" : "odjela"}</div>
        <div className="font-bold text-sm text-green-900 dark:text-green-100 leading-snug">Ukupno</div>
      </div>
      <div className="text-[11px] space-y-0.5 tabular-nums font-semibold text-green-900 dark:text-green-100">
        {ha > 0 && <div>{fmtBroj(ha)} ha</div>}
        {stabala > 0 && <div>{fmtBroj(stabala, 0)} st</div>}
        {km > 0 && <div>{fmtBroj(km)} km</div>}
      </div>
    </div>
  );
}
