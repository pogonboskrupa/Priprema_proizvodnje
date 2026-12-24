"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Korisnik, Odjel } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useGodinaPlana } from "@/context/GodinaPlanaContext";
import { useUnosiRefresh } from "@/hooks/useUnosiRefresh";
import { getKorisnici, getOdjeli, getRadUOdjelima, otkljucajPlan, zakljuciPlan } from "@/lib/db";
import {
  jeZavrsen, ostvarenoPoPlanu, redoviPlana, zbirPlana, type RadUOdjelu, type RedArhive, type ZbirPlana,
} from "@/lib/arhiva-plana";
import { godineEvidencije } from "@/lib/godine";
import { godinaSjece, staraRjesenja } from "@/lib/plan-sjece";
import { jeSuperAdmin } from "@/lib/sumarija";
import { porukaGreske } from "@/lib/zakljucavanje";
import { cmpOdjel, fmtDate } from "@/lib/format";
import { fmtBroj } from "@/lib/sihtarica";
import { ConfirmModal } from "@/components/ConfirmModal";
import { Icon } from "@/components/Icon";

const DUGME = "inline-flex items-center gap-1.5 rounded-lg border border-gray-300 dark:border-gray-600 px-3 py-2 text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-40";
const KARTICA = "overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-sm";
const TH = "px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 whitespace-nowrap";
const TD = "px-3 py-2.5 whitespace-nowrap";
const BROJ = `${TD} text-right tabular-nums`;

const broj = (n: number, dec = 1) => (n > 0 ? fmtBroj(n, dec) : "–");
const postotak = (uradjeno: number, plan: number) => (plan > 0 ? Math.round((uradjeno / plan) * 100) : null);

interface Podaci { odjeli: Odjel[]; korisnici: Korisnik[]; rad: RadUOdjelu[] }

export default function ArhivaPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const smije = session?.role === "admin";

  useEffect(() => {
    if (loading) return;
    if (!session) router.replace("/login/");
    else if (!smije) router.replace("/");
  }, [loading, session, smije, router]);

  return smije ? <Arhiva /> : null;
}

function Arhiva() {
  const { session, sumarijaId } = useAuth();
  const { godina, tekuca, setGodina, brava, odjelZakljucan } = useGodinaPlana();
  const [podaci, setPodaci] = useState<Podaci | null>(null);
  const [greska, setGreska] = useState("");
  const [poruka, setPoruka] = useState("");
  const [potvrda, setPotvrda] = useState<"zakljuci" | "otkljucaj" | null>(null);
  const [snima, setSnima] = useState(false);

  const ucitaj = useCallback(() => Promise.all([
    getOdjeli({ ukljuciArhivirane: true }), getKorisnici({ ukljuciArhivirane: true }), getRadUOdjelima(),
  ]).then(([odjeli, korisnici, rad]) => setPodaci({ odjeli, korisnici, rad }))
    .catch(() => setGreska("Podaci nisu učitani. Provjeri internet i osvježi stranicu.")), []);
  useEffect(() => { ucitaj(); }, [ucitaj]);
  useUnosiRefresh(ucitaj);

  const godine = useMemo(() => {
    if (!podaci) return [];
    const ostvareno = ostvarenoPoPlanu(podaci.odjeli, podaci.rad);
    const stara = staraRjesenja(podaci.korisnici);
    return godineEvidencije({ iSljedeca: true }).map((g) => {
      const redovi = redoviPlana(podaci.odjeli, g, ostvareno, stara, (o) => odjelZakljucan(o, g));
      return { godina: g, redovi, zbir: zbirPlana(redovi) };
    });
  }, [podaci, odjelZakljucan]);

  if (!podaci) return <p role={greska ? "alert" : undefined} className={`text-sm ${greska ? "text-red-700 dark:text-red-300" : "text-gray-400"}`}>{greska || "Učitavanje…"}</p>;

  const izabrana = godine.find((g) => g.godina === godina);
  const redovi = [...(izabrana?.redovi ?? [])].sort((a, b) => cmpOdjel(a.odjel, b.odjel));
  const ime = new Map(podaci.korisnici.map((k) => [k.id, k.fullName || k.ime]));
  const b = brava(godina);
  const sjeca = godinaSjece(godina);
  const sef = jeSuperAdmin(session);
  const nezavrseni = redovi.filter((r) => !jeZavrsen(r) && !r.prenesenoDalje);
  const stanjeGodine = (g: number) => (g > tekuca ? "u pripremi" : g === tekuca ? "u toku" : brava(g) ? "zaključano" : "otvoreno");

  async function izvrsi(akcija: "zakljuci" | "otkljucaj") {
    if (!session) return;
    setPotvrda(null);
    setSnima(true);
    setGreska("");
    setPoruka("");
    try {
      if (akcija === "zakljuci") await zakljuciPlan(godina, session.userId);
      else await otkljucajPlan(godina);
      await ucitaj();
      setPoruka(akcija === "zakljuci" ? `Plan za sječu ${sjeca} je zaključan.` : `Plan za sječu ${sjeca} je otključan i može se mijenjati.`);
    } catch (e) {
      setGreska(porukaGreske(e, "Nije uspjelo. Provjeri internet i pokušaj ponovo."));
    } finally {
      setSnima(false);
    }
  }

  async function excel() {
    const { exportXlsx } = await import("@/lib/export");
    await exportXlsx(redovi.map((r) => ({
      Sječa: sjeca, Doznaka: godina, GJ: r.odjel.gj, Odjel: r.odjel.broj,
      "Plan ha": r.stanje.povrsina, "Doznačeno ha": zaokruzi(r.ostvareno.ha), "% ha": postotak(r.ostvareno.ha, r.stanje.povrsina) ?? "",
      Stabala: r.ostvareno.stabala, "Vlake km": zaokruzi(r.ostvareno.km),
      "Četinari plan m³": r.stanje.plan_cet, "Četinari real. m³": r.stanje.real_cet,
      "Lišćari plan m³": r.stanje.plan_lis, "Lišćari real. m³": r.stanje.real_lis,
      Projektant: ime.get(r.projektantId ?? "") ?? "",
      "Doznaka završena": r.stanje.doznaceno ? "da" : "ne", "Vlake završene": r.stanje.vlakeProjektovane ? "da" : "ne",
      Preneseno: opisPrenosa(r, godina),
    })), `Plan_i_ostvareno_sjeca_${sjeca}`);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Arhiva godina</h1>
        <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">Plan i ostvareno po godinama. Klik na godinu prikazuje njene odjele.</p>
      </header>

      {greska && <p role="alert" className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950 px-4 py-2.5 text-sm text-red-700 dark:text-red-300">{greska}</p>}
      {poruka && <p role="status" className="rounded-lg border border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950 px-4 py-2.5 text-sm text-green-800 dark:text-green-200">{poruka}</p>}

      <div className={KARTICA}>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 dark:bg-gray-800">
            <tr>
              <th className={`${TH} text-left`}>Godina</th>
              <th className={`${TH} text-right`}>Završeno odjela</th>
              <ZaglavljeBrojki />
              <th className={`${TH} text-left`}>Stanje</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-gray-800 dark:text-gray-100">
            {godine.map(({ godina: g, zbir }) => (
              <tr key={g} onClick={() => setGodina(g)} className={`cursor-pointer ${g === godina ? "bg-green-50 dark:bg-green-950/40" : "hover:bg-gray-50 dark:hover:bg-gray-800/50"}`}>
                <td className={TD}>
                  <button type="button" aria-pressed={g === godina} className="text-left font-bold focus:outline-none focus-visible:underline">Sječa {godinaSjece(g)}</button>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">doznaka {g}</span>
                </td>
                <td className={BROJ}>{zbir.zavrseno} od {zbir.odjela}</td>
                <Brojke z={zbir} />
                <td className={TD}><Stanje naziv={stanjeGodine(g)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="plan-godine" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="plan-godine" className="text-lg font-bold text-gray-900 dark:text-gray-50">Sječa {sjeca}: plan i ostvareno</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {b ? `Zaključano ${fmtDate(b.datum)}${ime.get(b.korisnikId) ? `, ${ime.get(b.korisnikId)}` : ""}. Brojke su zapisane tog dana.`
                : godina >= tekuca ? "Plan se može zaključati kad prođe godina doznake."
                : sumarijaId === null ? "Za zaključavanje izaberi jednu šumariju." : "Plan je otvoren za izmjene."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" onClick={excel} disabled={redovi.length === 0} className={DUGME}><Icon name="download" className="h-4 w-4" />Excel</button>
            <button type="button" onClick={() => window.print()} className={DUGME}>Štampaj</button>
            {b && sef && <button type="button" onClick={() => setPotvrda("otkljucaj")} disabled={snima} className={DUGME}><Icon name="unlock" className="h-4 w-4" />Otključaj</button>}
            {!b && godina < tekuca && sumarijaId !== null && (
              <button type="button" onClick={() => setPotvrda("zakljuci")} disabled={snima || redovi.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-40">
                <Icon name="lock" className="h-4 w-4" />{snima ? "Zaključavam…" : "Zaključi plan"}
              </button>
            )}
          </div>
        </div>

        {redovi.length === 0 || !izabrana ? (
          <p className="rounded-xl border border-dashed border-gray-300 dark:border-gray-700 py-10 text-center text-sm text-gray-500 dark:text-gray-400">U planu za sječu {sjeca} nema odjela.</p>
        ) : (
          <div className={KARTICA}>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-gray-800">
                <tr>
                  <th className={`${TH} text-left`}>Odjel</th>
                  <th className={`${TH} text-left`}>Projektant</th>
                  <ZaglavljeBrojki />
                  <th className={`${TH} text-left`}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800 text-gray-800 dark:text-gray-100">
                {redovi.map((r) => (
                  <tr key={r.odjel.id}>
                    <td className={`${TD} font-semibold`}>{r.odjel.gj} / {r.odjel.broj}</td>
                    <td className={TD}>{ime.get(r.projektantId ?? "") ?? <span className="text-gray-400">–</span>}</td>
                    <Brojke z={zbirPlana([r])} />
                    <td className={`${TD} text-xs`}>
                      <span className={jeZavrsen(r) ? "font-semibold text-green-700 dark:text-green-400" : "text-amber-700 dark:text-amber-400"}>
                        {jeZavrsen(r) ? "✓ završeno" : `nije završeno: ${[!r.stanje.doznaceno && "doznaka", !r.stanje.vlakeProjektovane && "vlake"].filter(Boolean).join(", ")}`}
                      </span>
                      {opisPrenosa(r, godina) && <span className="block text-gray-500 dark:text-gray-400">{opisPrenosa(r, godina)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-gray-300 dark:border-gray-600 bg-gray-50 dark:bg-gray-800/60 font-bold text-gray-900 dark:text-gray-50">
                <tr>
                  <td className={TD} colSpan={2}>Ukupno ({izabrana.zbir.odjela})</td>
                  <Brojke z={izabrana.zbir} />
                  <td className={`${TD} text-xs`}>{izabrana.zbir.zavrseno} završeno{izabrana.zbir.preneseno ? ` · ${izabrana.zbir.preneseno} preneseno` : ""}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Doznaka i vlake dolaze iz unosa rada. Rad iz januara računa se u stari plan dok odjel nije u novom. Zaključavanje plana ne zaključava unose rada; za to služi zaključavanje mjeseci u Postavkama.
        </p>
      </section>

      {potvrda && (
        <ConfirmModal
          msg={potvrda === "zakljuci"
            ? `Zaključati plan za sječu ${sjeca}? Odjeli, projektanti, statusi i brojke više se neće moći mijenjati, a otključati može samo Šef sektora.${nezavrseni.length ? ` Pažnja: nije završeno ni preneseno odjela: ${nezavrseni.length} (${nezavrseni.slice(0, 5).map((r) => `${r.odjel.gj} / ${r.odjel.broj}`).join(", ")}${nezavrseni.length > 5 ? "…" : ""}).` : ""}`
            : `Otključati plan za sječu ${sjeca}? Brojke će se opet računati iz unosa, a pri novom zaključavanju zapisuju se ponovo.`}
          okLabel={potvrda === "zakljuci" ? "Zaključi" : "Otključaj"}
          okColor="amber"
          onOk={() => izvrsi(potvrda)}
          onCancel={() => setPotvrda(null)}
        />
      )}
    </div>
  );
}

const zaokruzi = (n: number) => Math.round(n * 100) / 100;

function opisPrenosa(r: RedArhive, godina: number): string {
  return [
    r.prenesenoIz !== undefined && `ostatak iz ${godinaSjece(r.prenesenoIz)}`,
    r.prenesenoDalje && `ostatak ide u ${godinaSjece(godina + 1)}`,
  ].filter(Boolean).join(", ");
}

function ZaglavljeBrojki() {
  return ["Plan ha", "Doznačeno ha", "%", "Stabala", "Vlake km", "Plan m³", "Real. m³"].map((n) => (
    <th key={n} className={`${TH} text-right`}>{n}</th>
  ));
}

function Brojke({ z }: { z: ZbirPlana }) {
  const p = postotak(z.ha, z.planHa);
  return (
    <>
      <td className={BROJ}>{broj(z.planHa)}</td>
      <td className={BROJ}>{broj(z.ha)}</td>
      <td className={`${BROJ} ${p !== null && p > 100 ? "text-amber-700 dark:text-amber-400" : ""}`}>{p === null ? "–" : `${p}%`}</td>
      <td className={BROJ}>{broj(z.stabala, 0)}</td>
      <td className={BROJ}>{broj(z.km)}</td>
      <td className={BROJ}>{broj(z.planM3, 0)}</td>
      <td className={BROJ}>{broj(z.realM3, 0)}</td>
    </>
  );
}

function Stanje({ naziv }: { naziv: string }) {
  const stil = naziv === "u toku" ? "bg-green-100 dark:bg-green-900/60 text-green-800 dark:text-green-200"
    : naziv === "zaključano" ? "bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
    : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200";
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${stil}`}>
      {naziv === "zaključano" && <Icon name="lock" className="h-3 w-3" />}{naziv}
    </span>
  );
}
