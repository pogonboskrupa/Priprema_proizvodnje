"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { BrziUnos } from "@/components/BrziUnos";
import { jeProjektant } from "@/lib/sumarija";
import { localDateStr } from "@/lib/format";

interface BrziUnosCtx {
  /** Vodi li prijavljeni korisnik vlastitu evidenciju (projektant ili vodeći projektant) */
  mozeUpisati: boolean;
  otvori: (datum?: string) => void;
}

const Ctx = createContext<BrziUnosCtx>({ mozeUpisati: false, otvori: () => {} });

export function BrziUnosProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [datum, setDatum] = useState<string | null>(null);
  const mozeUpisati = !!session && jeProjektant(session);
  const otvori = useCallback((d?: string) => setDatum(d ?? localDateStr()), []);
  const zatvori = useCallback(() => setDatum(null), []);
  const vrijednost = useMemo(() => ({ mozeUpisati, otvori }), [mozeUpisati, otvori]);
  return (
    <Ctx.Provider value={vrijednost}>
      {children}
      {datum && mozeUpisati && <BrziUnos pocetniDatum={datum} onZatvori={zatvori} />}
    </Ctx.Provider>
  );
}

export const useBrziUnos = () => useContext(Ctx);
