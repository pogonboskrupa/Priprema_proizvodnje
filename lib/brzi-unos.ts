import type { UnosRada, VrstaRada } from "@/lib/types";

/** Vrste koje se mogu ponuditi "kao zadnji put" — odsustva se nikad ne predlažu sama */
const RAD: ReadonlySet<VrstaRada> = new Set<VrstaRada>(["DOZNAKA", "VLAKA", "TEREN", "KANCELARIJA"]);

export interface Prijedlog {
  vrsta: VrstaRada;
  odjelId: string;
}

/** Zadnji rad prije odabranog dana: vrsta i odjel za popunu forme. Brojevi se namjerno ne prenose. */
export function prijedlogIzZadnjeg(mojiUnosi: readonly UnosRada[], datum: string): Prijedlog | null {
  const raniji = mojiUnosi
    .filter((u) => RAD.has(u.vrsta) && u.datum.slice(0, 10) < datum)
    .sort((a, b) => b.datum.localeCompare(a.datum));
  const zadnji = raniji[0];
  if (!zadnji) return null;
  // odjel iz zadnjeg rada na terenu i kad je zadnji dan bio kancelarija
  const odjelId = zadnji.odjelId || raniji.find((u) => u.odjelId)?.odjelId || "";
  return { vrsta: zadnji.vrsta, odjelId };
}

/** Ponedjeljak sedmice u kojoj je dan */
export function ponedjeljakSedmice(d: Date): Date {
  const p = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  p.setDate(p.getDate() - ((p.getDay() || 7) - 1));
  return p;
}
