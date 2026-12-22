"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { getSviKorisnici, pratiIzgled, sacuvajTemu, ukloniTemu } from "@/lib/db";
import {
  OBLICI, PROFILI, STILOVI, ZADANA_TEMA, cssVarijable, kljucKorisnika, razrijesiTemu,
  type Dugmad, type Tema, type Teme, type Traka,
} from "@/lib/izgled";
import { jeSuperAdmin } from "@/lib/sumarija";
import type { Korisnik } from "@/lib/types";

const input = "border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-green-600";
const seg = (on: boolean) => `px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
  on ? "bg-white dark:bg-gray-900 text-green-800 dark:text-green-300 shadow-sm" : "text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100"
}`;

/** Naziv profila za prikaz (grupa ili pojedinačni korisnik) */
function nazivProfila(kljuc: string, korisnici: readonly Korisnik[]): string {
  const g = PROFILI.find((p) => p.kljuc === kljuc);
  if (g) return g.naziv;
  const k = korisnici.find((x) => kljucKorisnika(x.id) === kljuc);
  return k ? (k.fullName || k.ime) : "nepoznat korisnik";
}

/** Tema koju bi profil dobio bez vlastite: za grupu je to "Svi", za korisnika njegov najuži profil */
function naslijedjena(kljuc: string, teme: Teme, korisnici: readonly Korisnik[]): { tema: Tema; izvor: string } | null {
  const bez = Object.fromEntries(Object.entries(teme).filter(([k]) => k !== kljuc));
  const k = korisnici.find((x) => kljucKorisnika(x.id) === kljuc);
  if (k) return razrijesiTemu(bez, { id: k.id, role: k.role, sumarijaId: k.sumarijaId, operater: k.operater, sihter: k.sihter });
  return kljuc !== "sve" && bez.sve ? { tema: bez.sve, izvor: "sve" } : null;
}

export function EditorIzgleda({ toast }: { toast: (msg: string) => void }) {
  const [teme, setTeme] = useState<Teme | null>(null);
  const [korisnici, setKorisnici] = useState<Korisnik[]>([]);
  const [kljuc, setKljuc] = useState("sve");
  const [forma, setForma] = useState<Tema>(ZADANA_TEMA);
  const [snima, setSnima] = useState(false);

  useEffect(() => pratiIzgled(setTeme), []);
  // toast iz roditelja je nova funkcija pri svakom renderu — ref sprječava ponovno učitavanje
  const toastRef = useRef(toast);
  useEffect(() => { toastRef.current = toast; });
  useEffect(() => {
    getSviKorisnici()
      .then((k) => setKorisnici(k.filter((x) => !x.arhiviran && !jeSuperAdmin(x)).sort((a, b) => (a.fullName || a.ime).localeCompare(b.fullName || b.ime, "bs"))))
      .catch(() => toastRef.current("Spisak korisnika nije učitan."));
  }, []);

  const vlastita = teme?.[kljuc] ?? null;
  const nasl = useMemo(() => (teme ? naslijedjena(kljuc, teme, korisnici) : null), [teme, kljuc, korisnici]);

  // novi profil ili tema stigla s mreže: forma kreće od onoga što profil sada stvarno vidi
  const izvorForme = vlastita ?? nasl?.tema ?? ZADANA_TEMA;
  const [ucitanZa, setUcitanZa] = useState<string | null>(null);
  if (teme && ucitanZa !== kljuc) {
    setUcitanZa(kljuc);
    setForma(izvorForme);
  }

  const izmijenjeno = JSON.stringify(forma) !== JSON.stringify(izvorForme);
  const naziv = nazivProfila(kljuc, korisnici);

  const setTraka = (dio: "gornja" | "donja", p: Partial<Traka>) => setForma((f) => ({ ...f, [dio]: { ...f[dio], ...p } }));
  const setDugmad = (p: Partial<Dugmad>) => setForma((f) => ({ ...f, dugmad: { ...f.dugmad, ...p } }));

  async function sacuvaj() {
    setSnima(true);
    try {
      await sacuvajTemu(kljuc, forma);
      toast(`Izgled sačuvan za: ${naziv} ✓`);
    } catch {
      toast("Izgled nije sačuvan. Provjeri internet i pokušaj ponovo.");
    } finally {
      setSnima(false);
    }
  }

  async function ukloni() {
    setSnima(true);
    try {
      await ukloniTemu(kljuc);
      setUcitanZa(null);
      toast(`${naziv}: vlastiti izgled uklonjen ✓`);
    } catch {
      toast("Promjena nije sačuvana. Provjeri internet i pokušaj ponovo.");
    } finally {
      setSnima(false);
    }
  }

  if (!teme) return <p className="py-10 text-center text-sm text-gray-400">Učitavam izgled…</p>;

  return (
    <div className="space-y-4">
      <section className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4 flex flex-wrap items-end gap-4">
        <label className="grid gap-1 text-xs font-medium text-gray-600 dark:text-gray-300 min-w-[16rem]">
          Profil
          <select id="editor-profil" value={kljuc} onChange={(e) => setKljuc(e.target.value)} className={input}>
            <optgroup label="Grupe">
              {PROFILI.map((p) => <option key={p.kljuc} value={p.kljuc}>{p.naziv}{teme[p.kljuc] ? " ●" : ""}</option>)}
            </optgroup>
            {korisnici.length > 0 && (
              <optgroup label="Pojedinačni korisnici">
                {korisnici.map((k) => <option key={k.id} value={kljucKorisnika(k.id)}>{k.fullName || k.ime}{teme[kljucKorisnika(k.id)] ? " ●" : ""}</option>)}
              </optgroup>
            )}
          </select>
        </label>
        <p className="text-sm text-gray-600 dark:text-gray-300 flex-1 min-w-[14rem]">
          {vlastita
            ? <><b className="text-green-700 dark:text-green-400">Vlastiti izgled.</b> Ovaj profil koristi izgled sačuvan ovdje.</>
            : nasl
              ? <>Trenutno nasljeđuje izgled profila <b>{nazivProfila(nasl.izvor, korisnici)}</b>. Snimanjem dobija vlastiti.</>
              : <>Koristi osnovni izgled aplikacije. Snimanjem dobija vlastiti.</>}
          <span className="block mt-0.5 text-xs text-gray-400">Prednost ima najuži profil: korisnik → operater/šihter → uloga → svi. ● = profil ima vlastiti izgled.</span>
        </p>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_24rem] items-start">
        <div className="space-y-4">
          <Kartica naslov="Gornja traka">
            <TrakaPolja id="g" t={forma.gornja} onChange={(p) => setTraka("gornja", p)} aktivnoOpis="Oznaka aktivne stranice" />
          </Kartica>
          <Kartica naslov="Donja traka (mobitel)">
            <TrakaPolja id="d" t={forma.donja} onChange={(p) => setTraka("donja", p)} aktivnoOpis="Aktivna stavka" tekstOpis="Neaktivne stavke" />
          </Kartica>
          <Kartica naslov="Dugmad">
            <div className="grid gap-4 sm:grid-cols-2">
              <BojaPolje id="b-pozadina" label="Boja dugmeta" value={forma.dugmad.pozadina} onChange={(v) => setDugmad({ pozadina: v })} />
              <BojaPolje id="b-tekst" label="Boja slova" value={forma.dugmad.tekst} onChange={(v) => setDugmad({ tekst: v })} />
              <BojaPolje id="b-upis" label="Dugme ＋ Upiši" value={forma.dugmad.upis} onChange={(v) => setDugmad({ upis: v })} />
              <ProvidnostPolje id="b-prov" value={forma.dugmad.providnost} onChange={(v) => setDugmad({ providnost: v })} />
            </div>
            <Izbor label="Oblik (dugmad i stavke gornje trake)" opcije={OBLICI} value={forma.dugmad.oblik} onChange={(v) => setDugmad({ oblik: v })} />
            <Izbor label="Dizajn dugmeta" opcije={STILOVI} value={forma.dugmad.stil} onChange={(v) => setDugmad({ stil: v })} />
          </Kartica>
        </div>

        <div className="space-y-3 lg:sticky lg:top-20">
          <Pregled tema={forma} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={sacuvaj} disabled={snima || (!izmijenjeno && !!vlastita)}
              className="px-4 py-2 rounded-lg bg-green-700 text-white text-sm font-semibold hover:bg-green-800 disabled:opacity-50">
              {snima ? "Čuvam…" : `Sačuvaj za: ${naziv}`}
            </button>
            <button type="button" onClick={() => setForma(ZADANA_TEMA)}
              className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800">
              Osnovne vrijednosti
            </button>
            {vlastita && (
              <button type="button" onClick={ukloni} disabled={snima}
                className="px-3 py-2 rounded-lg text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50">
                Ukloni vlastiti izgled
              </button>
            )}
          </div>
          {izmijenjeno && <p className="text-xs text-amber-700 dark:text-amber-400">Promjene još nisu sačuvane — pregled ih već prikazuje.</p>}
        </div>
      </div>
    </div>
  );
}

function Kartica({ naslov, children }: { naslov: string; children: ReactNode }) {
  return (
    <section className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4 space-y-4">
      <h3 className="font-semibold text-gray-700 dark:text-gray-200">{naslov}</h3>
      {children}
    </section>
  );
}

function TrakaPolja({ id, t, onChange, aktivnoOpis, tekstOpis = "Boja slova" }: {
  id: string; t: Traka; onChange: (p: Partial<Traka>) => void; aktivnoOpis: string; tekstOpis?: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <BojaPolje id={`${id}-pozadina`} label="Podloga" value={t.pozadina} onChange={(v) => onChange({ pozadina: v })} />
      <BojaPolje id={`${id}-tekst`} label={tekstOpis} value={t.tekst} onChange={(v) => onChange({ tekst: v })} />
      <BojaPolje id={`${id}-aktivno`} label={aktivnoOpis} value={t.aktivno} onChange={(v) => onChange({ aktivno: v })} />
      <ProvidnostPolje id={`${id}-prov`} value={t.providnost} onChange={(v) => onChange({ providnost: v })} />
    </div>
  );
}

function BojaPolje({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  const [tekst, setTekst] = useState(value);
  const [za, setZa] = useState(value);
  if (za !== value) { setZa(value); setTekst(value); }
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium text-gray-600 dark:text-gray-300">{label}</label>
      <div className="flex items-center gap-2">
        <input id={id} type="color" value={value} onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 flex-shrink-0 cursor-pointer rounded-md border border-gray-300 dark:border-gray-600 bg-transparent p-0.5" />
        <input aria-label={`${label} (hex)`} value={tekst} maxLength={7} spellCheck={false}
          onChange={(e) => {
            const v = e.target.value.trim();
            setTekst(v);
            if (/^#[0-9a-f]{6}$/i.test(v)) onChange(v.toLowerCase());
          }}
          className={`${input} w-28 font-mono uppercase`} />
      </div>
    </div>
  );
}

function ProvidnostPolje({ id, value, onChange }: { id: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium text-gray-600 dark:text-gray-300 flex justify-between">
        Neprozirnost podloge <span className="tabular-nums text-gray-500">{value}%</span>
      </label>
      <input id={id} type="range" min={0} max={100} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-green-700" />
    </div>
  );
}

function Izbor<T extends string>({ label, opcije, value, onChange }: {
  label: string; opcije: readonly { id: T; naziv: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-gray-600 dark:text-gray-300">{label}</span>
      <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 p-1 rounded-lg bg-gray-100 dark:bg-gray-800 w-fit">
        {opcije.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)} className={seg(value === o.id)}>
            {o.naziv}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Umanjena aplikacija s istim CSS pravilima kao prava; prugasta pozadina pokazuje providnost */
function Pregled({ tema }: { tema: Tema }) {
  const stil = { ...cssVarijable(tema), backgroundImage: "repeating-linear-gradient(135deg, #d8e0da 0 10px, #f0f4f1 10px 20px)" } as CSSProperties;
  const link = "tema-gornja-link px-2 py-1 text-[11px] font-medium";
  const celija = "tema-donja-celija flex-1 relative flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[10px] font-medium";
  return (
    <section aria-label="Pregled izgleda" className="rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden">
      <div data-tema="" style={stil} className="relative">
        <div className="tema-gornja flex items-center gap-1 px-3 h-11">
          <span className="text-xs font-bold mr-2">Priprema</span>
          <span className={link} aria-current="page">Početna</span>
          <span className={link}>Unos</span>
          <span className={link}>Izvještaji</span>
        </div>
        <div className="tema-gornja-pod h-1.5" />
        <div className="px-4 py-6 flex flex-wrap items-center gap-2">
          <button type="button" tabIndex={-1} className="px-4 py-2 rounded-lg bg-green-700 text-white text-sm font-semibold">Sačuvaj</button>
          <button type="button" tabIndex={-1} className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-gray-700">Odustani</button>
        </div>
        <div className="tema-donja flex border-t">
          {["Početna", "Unos", "Šihtarica", "Više"].map((n, i) => (
            <span key={n} className={celija} aria-current={i === 0 ? "page" : undefined}>
              {i === 0 && <span className="tema-donja-indikator absolute top-0 inset-x-4 h-[3px] rounded-b-full" aria-hidden />}
              <span className="h-4 w-4 rounded-sm border-2 border-current opacity-80" aria-hidden />
              {n}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
