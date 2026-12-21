"use client";
import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { pratiIzgled } from "@/lib/db";
import { cssVarijable, ocistiTemu, razrijesiTemu, type Tema } from "@/lib/izgled";

const CACHE = "ppnext_tema";

function primijeni(tema: Tema | null) {
  const root = document.documentElement;
  const vars = cssVarijable(tema ?? ocistiTemu(null));
  for (const [k, v] of Object.entries(vars)) {
    if (tema) root.style.setProperty(k, v);
    else root.style.removeProperty(k);
  }
  if (tema) root.dataset.tema = "";
  else delete root.dataset.tema;
}

/** Primjenjuje temu prijavljenog korisnika na cijelu aplikaciju; zadnja tema se pamti da nema treptaja pri pokretanju */
export default function TemaIzgleda() {
  const { session } = useAuth();
  const id = session?.userId;
  const role = session?.role;
  const sumarijaId = session?.sumarijaId;
  const operater = session?.operater;
  const sihter = session?.sihter;

  useEffect(() => {
    if (!id) {
      primijeni(null);
      try { localStorage.removeItem(CACHE); } catch { /* privatni prozor */ }
      return;
    }
    try {
      const sacuvano = localStorage.getItem(CACHE);
      if (sacuvano) primijeni(ocistiTemu(JSON.parse(sacuvano)));
    } catch { /* bez keša — tema stiže s mreže */ }

    return pratiIzgled((teme) => {
      const r = razrijesiTemu(teme, { id, role, sumarijaId, operater, sihter });
      primijeni(r?.tema ?? null);
      try {
        if (r) localStorage.setItem(CACHE, JSON.stringify(r.tema));
        else localStorage.removeItem(CACHE);
      } catch { /* privatni prozor */ }
    });
  }, [id, role, sumarijaId, operater, sihter]);

  return null;
}
