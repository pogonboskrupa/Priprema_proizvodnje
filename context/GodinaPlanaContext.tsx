"use client";
import { createContext, useContext, useState, type ReactNode } from "react";

interface GodinaPlana {
  /** Godina doznake; siječe se godinu kasnije */
  godina: number;
  tekuca: number;
  setGodina: (g: number) => void;
}

const Ctx = createContext<GodinaPlana | null>(null);

/** Zajednički izbor godine za podtabove Plana doznake — ostaje isti pri prelasku među njima */
export function GodinaPlanaProvider({ children }: { children: ReactNode }) {
  const [tekuca] = useState(() => new Date().getFullYear());
  const [godina, setGodina] = useState(tekuca);
  return <Ctx.Provider value={{ godina, tekuca, setGodina }}>{children}</Ctx.Provider>;
}

export function useGodinaPlana(): GodinaPlana {
  const v = useContext(Ctx);
  if (!v) throw new Error("useGodinaPlana izvan GodinaPlanaProvider");
  return v;
}
