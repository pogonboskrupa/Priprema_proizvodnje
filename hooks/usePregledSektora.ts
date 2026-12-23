"use client";
import { useEffect, useState } from "react";
import {
  getRadSvihSumarija, getZadnjiDanPoProjektantu, getGodisnjePlanPoProjektantu, getRezimePoOdjelima, getZakljucanoDo,
  type OdjelMjesecRezime, type PlanProjektantRed, type ZadnjiDan,
} from "@/lib/db";
import type { RedSumarije } from "@/lib/po-sumarijama";
import type { ZakljucanoDo } from "@/lib/zakljucavanje";
import { useUnosiRefresh } from "@/hooks/useUnosiRefresh";

export interface Mjesec { godina: number; mjesec: number }

export interface PodaciSektora {
  /** Sve šumarije; filtriranje po izboru radi pozivalac */
  redovi: RedSumarije[];
  zadnji: Record<string, ZadnjiDan>;
  plan: PlanProjektantRed[];
  /** Samo kad je odabrana jedna šumarija */
  odjeli: OdjelMjesecRezime[];
  zakljucano: Record<string, ZakljucanoDo>;
}

export function usePregledSektora({ godina, mjesec }: Mjesec, sumarijaId: string | null) {
  const kljuc = `${godina}-${mjesec}|${sumarijaId ?? ""}`;
  const [stanje, setStanje] = useState<{ kljuc: string; podaci: PodaciSektora } | null>(null);
  const [greska, setGreska] = useState(false);
  const [tick, setTick] = useState(0);
  useUnosiRefresh(() => setTick((t) => t + 1));

  useEffect(() => {
    let otkazano = false;
    const od = new Date(godina, mjesec - 1, 1);
    const do_ = new Date(godina, mjesec, 0, 23, 59, 59, 999);
    (async () => {
      const [redovi, zadnji, plan, odjeli] = await Promise.all([
        getRadSvihSumarija(od, do_),
        getZadnjiDanPoProjektantu(),
        getGodisnjePlanPoProjektantu(new Date().getFullYear()),
        sumarijaId ? getRezimePoOdjelima(od, do_) : Promise.resolve([]),
      ]);
      const zakljucano = Object.fromEntries(
        await Promise.all(redovi.map(async (r) => [r.sumarija.id, await getZakljucanoDo(r.sumarija.id)] as const)),
      );
      if (otkazano) return;
      setStanje({ kljuc, podaci: { redovi, zadnji, plan, odjeli, zakljucano } });
      setGreska(false);
    })().catch(() => { if (!otkazano) setGreska(true); });
    return () => { otkazano = true; };
  }, [godina, mjesec, sumarijaId, kljuc, tick]);

  // stari podaci se ne prikazuju pod novim mjesecom ili šumarijom
  return { podaci: stanje?.kljuc === kljuc ? stanje.podaci : null, greska };
}
