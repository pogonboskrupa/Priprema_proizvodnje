import type { Odjel, UnosRada } from "@/lib/types";
import { cmpOdjel } from "@/lib/format";
import { planUnosa } from "@/lib/arhiva-plana";
import { odjelZaGodinu } from "@/lib/plan-sjece";

export function recentOdjelIdsByInzinjer(unosi: UnosRada[]): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const seen = new Set<string>();
  const sorted = [...unosi].sort((a, b) => b.datum.localeCompare(a.datum));
  for (const u of sorted) {
    if (!u.odjelId) continue;
    const key = `${u.inzinjerId}|${u.odjelId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = result.get(u.inzinjerId);
    if (list) list.push(u.odjelId);
    else result.set(u.inzinjerId, [u.odjelId]);
  }
  return result;
}

export interface GrupeOdjela {
  /** Godina doznake na koju se plan odnosi */
  godina: number;
  nedavno: Odjel[];
  uPlanu: Odjel[];
  /** Iz prošlog plana, još se rade (npr. doznaka koja se završava u januaru) */
  nezavrseni: Odjel[];
  ostali: Odjel[];
}

/** Gdje se odjel nudi za rad na zadani dan */
function mjestoOdjela(o: Odjel, datum: string): "uPlanu" | "nezavrseni" | "ostali" {
  const plan = planUnosa(o, datum);
  if (plan === Number(datum.slice(0, 4))) return "uPlanu";
  if (plan === null) return "ostali";
  const s = odjelZaGodinu(o, plan);
  return s.doznaceno && s.vlakeProjektovane ? "ostali" : "nezavrseni";
}

export const jeAktuelan = (o: Odjel, datum: string): boolean => mjestoOdjela(o, datum) !== "ostali";

/**
 * Odjeli za izbor pri unosu rada na zadani dan. Nedavno rađeni idu prvi samo dok su aktuelni:
 * odjel završen u prošlom planu ne nudi se ispred novih. Dok plana za tu godinu nema, važe svi nedavni.
 */
export function grupeOdjela(odjeli: readonly Odjel[], nedavniIds: readonly string[], datum: string): GrupeOdjela {
  const godina = Number(datum.slice(0, 4));
  const g: GrupeOdjela = { godina, nedavno: [], uPlanu: [], nezavrseni: [], ostali: [] };
  const poId = new Map(odjeli.map((o) => [o.id, { o, v: mjestoOdjela(o, datum) }]));
  const imaPlan = [...poId.values()].some((x) => x.v === "uPlanu");
  const nedavni = new Set(nedavniIds.filter((id) => { const x = poId.get(id); return !!x && (x.v !== "ostali" || !imaPlan); }));
  g.nedavno = [...nedavni].map((id) => poId.get(id)!.o);
  for (const [id, { o, v }] of poId) if (!nedavni.has(id)) g[v].push(o);
  for (const k of ["uPlanu", "nezavrseni", "ostali"] as const) g[k].sort(cmpOdjel);
  return g;
}

/** Projektant koji sada radi samo jedan odjel: taj je odmah izabran */
export function jediniOdjel(ids: readonly string[] | undefined, odjeli: readonly Odjel[], datum: string): string {
  const { nedavno } = grupeOdjela(odjeli, ids ?? [], datum);
  return nedavno.length === 1 ? nedavno[0].id : "";
}
