import type { Odjel } from "@/lib/types";
import { planUnosa } from "@/lib/arhiva-plana";
import { godinaSjece } from "@/lib/plan-sjece";
import type { GrupeOdjela } from "@/lib/recent";

/** Opcije za <select>: prvo odjeli iz plana u kojem se taj dan radi */
export function OdjelOpcije({ grupe: g }: { grupe: GrupeOdjela }) {
  const grupa = (naziv: string, odjeli: readonly Odjel[]) => odjeli.length > 0 && (
    <optgroup key={naziv} label={naziv}>
      {odjeli.map((o) => <option key={o.id} value={o.id}>{o.gj} / {o.broj}</option>)}
    </optgroup>
  );
  const imaPrednost = g.nedavno.length + g.uPlanu.length + g.nezavrseni.length > 0;
  return (
    <>
      {grupa("Nedavno rađeni", g.nedavno)}
      {grupa(`U planu za sječu ${godinaSjece(g.godina)}`, g.uPlanu)}
      {grupa(`Nezavršeni iz sječe ${godinaSjece(g.godina - 1)}`, g.nezavrseni)}
      {grupa(imaPrednost ? "Nisu u planu" : "Odjeli", g.ostali)}
    </>
  );
}

/** Ispod izbora: kad rad ne ide u plan te godine, da se to vidi prije snimanja */
export function OdjelNapomena({ odjeli, odjelId, datum }: { odjeli: readonly Odjel[]; odjelId: string; datum: string }) {
  const o = odjeli.find((x) => x.id === odjelId);
  if (!o || !datum) return null;
  const godina = Number(datum.slice(0, 4));
  const plan = planUnosa(o, datum);
  if (plan === godina) return null;
  return plan === null
    ? <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Odjel nije u planu za sječu {godinaSjece(godina)}, pa se rad neće računati u plan.</p>
    : <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Računa se u plan za sječu {godinaSjece(plan)}.</p>;
}
