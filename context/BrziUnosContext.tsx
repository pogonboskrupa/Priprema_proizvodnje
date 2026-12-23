"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { BrziUnos } from "@/components/BrziUnos";
import { jeProjektant } from "@/lib/sumarija";
import { localDateStr } from "@/lib/format";

/** Upis za drugu osobu (vodeći projektant iz pregleda tima) */
export interface Osoba { id: string; ime: string }

interface BrziUnosCtx {
  /** Vodi li prijavljeni korisnik vlastitu evidenciju (projektant ili vodeći projektant) */
  mozeUpisati: boolean;
  otvori: (datum?: string, za?: Osoba) => void;
}

const Ctx = createContext<BrziUnosCtx>({ mozeUpisati: false, otvori: () => {} });

export function BrziUnosProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [upis, setUpis] = useState<{ datum: string; za?: Osoba } | null>(null);
  const mozeUpisati = !!session && jeProjektant(session);
  const otvori = useCallback((d?: string, za?: Osoba) => setUpis({ datum: d ?? localDateStr(), za }), []);
  const zatvori = useCallback(() => setUpis(null), []);
  const vrijednost = useMemo(() => ({ mozeUpisati, otvori }), [mozeUpisati, otvori]);
  return (
    <Ctx.Provider value={vrijednost}>
      {children}
      {upis && mozeUpisati && <BrziUnos key={`${upis.za?.id ?? ""}-${upis.datum}`} pocetniDatum={upis.datum} za={upis.za} onZatvori={zatvori} />}
    </Ctx.Provider>
  );
}

export const useBrziUnos = () => useContext(Ctx);
