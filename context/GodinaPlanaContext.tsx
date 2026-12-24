"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { pratiBravePlanova, type BravePlana } from "@/lib/db";
import { sumarijaOd } from "@/lib/sumarija";
import type { BravaPlana } from "@/lib/types";

interface GodinaPlana {
  /** Godina doznake; siječe se godinu kasnije */
  godina: number;
  tekuca: number;
  setGodina: (g: number) => void;
  /** Brava plana aktivne šumarije; null = otvoren (i kad su odabrane sve šumarije) */
  brava: (g: number) => BravaPlana | null;
  /** Da li je odabrana godina zaključana za šumariju ovog odjela */
  odjelZakljucan: (o: { sumarijaId?: string }, g?: number) => boolean;
}

const Ctx = createContext<GodinaPlana | null>(null);

/** Zajednički izbor godine za podtabove Plana doznake — ostaje isti pri prelasku među njima */
export function GodinaPlanaProvider({ children }: { children: ReactNode }) {
  const [tekuca] = useState(() => new Date().getFullYear());
  const [godina, setGodina] = useState(tekuca);
  const { sumarijaId } = useAuth();
  const [brave, setBrave] = useState<ReadonlyMap<string, BravePlana>>(new Map());
  useEffect(() => pratiBravePlanova(setBrave), []);

  const brava = useCallback((g: number) => (sumarijaId ? brave.get(sumarijaId)?.[g] ?? null : null), [brave, sumarijaId]);
  const odjelZakljucan = useCallback((o: { sumarijaId?: string }, g = godina) => !!brave.get(sumarijaOd(o))?.[g], [brave, godina]);
  const vrijednost = useMemo(() => ({ godina, tekuca, setGodina, brava, odjelZakljucan }), [godina, tekuca, brava, odjelZakljucan]);
  return <Ctx.Provider value={vrijednost}>{children}</Ctx.Provider>;
}

export function useGodinaPlana(): GodinaPlana {
  const v = useContext(Ctx);
  if (!v) throw new Error("useGodinaPlana izvan GodinaPlanaProvider");
  return v;
}
