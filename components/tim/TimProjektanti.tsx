"use client";
import { useMemo, useState } from "react";
import type { UnosRada, VrstaRada } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import { useBrziUnos } from "@/context/BrziUnosContext";
import { createUnos } from "@/lib/db";
import { VRSTA, vrsta as stilVrste } from "@/lib/vrste";
import { fmtBroj, ucinakLabel, zabranaUpisa } from "@/lib/sihtarica";
import { porukaGreske } from "@/lib/zakljucavanje";
import { jeNedjelja } from "@/lib/praznici";
import { localDateStr } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  DnevniPregled, SedmicnaMreza, PraznaCelija, UpisSvima, celijaStil, danKratko, zadaniDan, type Clan,
} from "@/components/tim/zajednicko";

/** Bez odjela i brojeva — ima smisla upisati istu vrstu cijelom timu */
const ZA_SVE = (["TEREN", "KANCELARIJA", "PRAZNIK"] as const).map((v) => ({ v, label: VRSTA[v].label, badge: VRSTA[v].badge }));

const zbir = (unosi: readonly UnosRada[]) => {
  const suma = (v: VrstaRada, f: (u: UnosRada) => unknown) => unosi.reduce((s, u) => s + (u.vrsta === v ? Number(f(u)) || 0 : 0), 0);
  return [
    [suma("DOZNAKA", (u) => u.hektari), 1],
    [suma("DOZNAKA", (u) => u.brojStabala), 0],
    [suma("VLAKA", (u) => u.kilometri), 1],
  ].map(([n, dec]) => (n > 0 ? fmtBroj(n, dec) : "–"));
};

const opisUnosa = (u: UnosRada) =>
  [`${stilVrste(u.vrsta).label}${u.odjel ? ` ${u.odjel.gj} ${u.odjel.broj}` : ""}`, ucinakLabel(u)].filter(Boolean).join(" · ");

export function TimProjektanti({ clanovi, unosi, datumi }: { clanovi: Clan[]; unosi: UnosRada[]; datumi: string[] }) {
  const { session } = useAuth();
  const { otvori } = useBrziUnos();
  const [izabrani, setIzabrani] = useState<string | null>(null);
  const [zaSve, setZaSve] = useState<VrstaRada | null>(null);
  const [snima, setSnima] = useState(false);
  const [poruka, setPoruka] = useState<{ tekst: string; greska: boolean } | null>(null);

  const dan = izabrani && datumi.includes(izabrani) ? izabrani : zadaniDan(datumi);

  // (projektant, dan) → unosi
  const poCeliji = useMemo(() => {
    const m = new Map<string, UnosRada[]>();
    for (const u of unosi) {
      const k = `${u.inzinjerId}|${u.datum.slice(0, 10)}`;
      m.set(k, [...(m.get(k) ?? []), u]);
    }
    return m;
  }, [unosi]);
  const uCeliji = (id: string, d: string) => poCeliji.get(`${id}|${d}`) ?? [];
  const uSedmici = (id: string) => datumi.flatMap((d) => uCeliji(id, d));

  const ceka = clanovi.filter((c) => uCeliji(c.id, dan).length === 0);
  const mozeZaSve = dan <= localDateStr() && !jeNedjelja(dan) && ceka.length > 0;

  async function upisiSvima(v: VrstaRada) {
    if (!session) return;
    setZaSve(null);
    setSnima(true);
    setPoruka(null);
    const za = ceka.filter((c) => !zabranaUpisa(dan, uCeliji(c.id, dan), v));
    try {
      await Promise.all(za.map((c) => createUnos({
        datum: dan, vrsta: v, inzinjerId: c.id, odjelId: "",
        createdById: session.userId, createdByRole: session.role,
      })));
      setPoruka({ tekst: `${VRSTA[v].label} upisano za ${za.length} (${danKratko(dan)})`, greska: false });
    } catch (e) {
      setPoruka({ tekst: porukaGreske(e, "Upis nije uspio. Provjeri internet i pogledaj šta je upisano."), greska: true });
    }
    setSnima(false);
  }

  return (
    <div className="space-y-3">
      {poruka && (
        <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${
          poruka.greska
            ? "border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300"
            : "border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-950 text-green-800 dark:text-green-200"
        }`}>{poruka.tekst}</p>
      )}

      <div className="md:hidden">
        <DnevniPregled
          clanovi={clanovi} datumi={datumi} dan={dan} onDan={setIzabrani}
          sazetak={(id) => uCeliji(id, dan).map(opisUnosa).join(", ") || null}
          onClan={(c) => otvori(dan, c)}
        />
      </div>

      <div className="hidden md:block">
        <SedmicnaMreza
          naslov="Projektant" clanovi={clanovi} datumi={datumi} dan={dan} onDan={setIzabrani}
          zbirovi={{ naslovi: ["ha", "stabala", "km"], red: (id) => zbir(uSedmici(id)), ukupno: zbir(clanovi.flatMap((c) => uSedmici(c.id))) }}
          celija={(c, d) => {
            const lista = uCeliji(c.id, d);
            const opis = `${c.ime}, ${danKratko(d)}`;
            if (!lista.length) return <PraznaCelija d={d} opis={opis} onClick={() => otvori(d, c)} />;
            const u = lista[0];
            const s = stilVrste(u.vrsta);
            return (
              <button type="button" onClick={() => otvori(d, c)} title={lista.map(opisUnosa).join("\n")}
                aria-label={`${opis}: ${lista.map(opisUnosa).join(", ")}`} className={`${celijaStil} ${s.badge}`}>
                <b className="truncate text-[12.5px]">
                  <span className="lg:hidden">{s.short}</span><span className="hidden lg:inline">{s.label}</span>
                  {u.odjel ? ` ${u.odjel.broj}` : ""}{lista.length > 1 ? ` +${lista.length - 1}` : ""}
                </b>
                {/* uska tabela: ha i stabala svako u svom redu umjesto odsijecanja */}
                {ucinakLabel(u) && (
                  <span className="flex flex-col xl:flex-row xl:gap-1 text-[11px] opacity-90">
                    {ucinakLabel(u).split(" · ").map((dio, i) => <span key={i} className="truncate">{i > 0 && <span className="hidden xl:inline">· </span>}{dio}</span>)}
                  </span>
                )}
              </button>
            );
          }}
        />
      </div>

      {mozeZaSve && <UpisSvima broj={ceka.length} dan={dan} opcije={ZA_SVE} onIzbor={setZaSve} disabled={snima} />}

      <p className="hidden md:block text-[13px] text-gray-500 dark:text-gray-400 print:hidden">
        Klik na ćeliju otvara upis za tu osobu i dan. Izmjene i brisanje su u podtabu „Unos učinka“.
      </p>

      {zaSve && (
        <ConfirmModal
          msg={`Upisati „${VRSTA[zaSve].label}“, ${danKratko(dan)}, za: ${ceka.map((c) => c.ime).join(", ")}?`}
          okLabel="Upiši" okColor="amber"
          onOk={() => upisiSvima(zaSve)}
          onCancel={() => setZaSve(null)}
        />
      )}
    </div>
  );
}
