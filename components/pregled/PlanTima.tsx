import type { PlanProjektantRed } from "@/lib/db";
import { fmtBroj } from "@/lib/sihtarica";
import { opisPlana } from "@/lib/plan-sjece";
import { SectionTitle, DetaljnoLink, ProgressBar, postotak } from "@/components/pregled/zajednicko";

export function PlanTima({ redovi, godina }: { redovi: PlanProjektantRed[]; godina: number }) {
  const aktivni = redovi.filter((r) => r.planHa > 0 || r.odradjeno > 0);
  if (aktivni.length === 0) return null;
  const plan = aktivni.reduce((s, r) => s + r.planHa, 0);
  const odradjeno = aktivni.reduce((s, r) => s + r.odradjeno, 0);
  const pct = postotak(odradjeno, plan);

  return (
    <section aria-labelledby="plan-naslov">
      <SectionTitle id="plan-naslov" title="Plan doznake" meta={opisPlana(godina)}
        action={<DetaljnoLink href="/realizacija">Realizacija</DetaljnoLink>} />
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 divide-y divide-gray-100 dark:divide-gray-800 shadow-sm">
        <div className="p-4 space-y-2">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-2xl font-bold tabular-nums text-green-700 dark:text-green-400">{fmtBroj(odradjeno)}</span>
            <span className="text-sm text-gray-500 dark:text-gray-400 tabular-nums">
              {plan > 0 ? `od ${fmtBroj(plan, 1)} ha` : "ha · plan nije postavljen"}
            </span>
            {plan > 0 && <span className="ml-auto text-sm font-semibold tabular-nums text-gray-700 dark:text-gray-200">{Math.round(pct)}%</span>}
          </div>
          {plan > 0 && <ProgressBar pct={pct} />}
        </div>
        <ul className="p-4 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3">
          {aktivni.map((r) => {
            const p = postotak(r.odradjeno, r.planHa);
            return (
              <li key={r.korisnikId} className="space-y-1">
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="font-medium text-gray-800 dark:text-gray-100 truncate">{r.ime}</span>
                  <span className="ml-auto text-xs tabular-nums text-gray-500 dark:text-gray-400 whitespace-nowrap">
                    {fmtBroj(r.odradjeno)}{r.planHa > 0 ? ` / ${fmtBroj(r.planHa, 1)} ha · ${Math.round(p)}%` : " ha · bez plana"}
                  </span>
                </div>
                {r.planHa > 0 && <ProgressBar pct={p} visina="h-1.5" />}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
