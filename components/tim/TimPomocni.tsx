"use client";
import { useCallback, useEffect, useState } from "react";
import type { VrstaPomocnog } from "@/lib/types";
import { useSihtePomocnih } from "@/hooks/useSihtePomocnih";
import { useZakljucavanje } from "@/hooks/useZakljucavanje";
import { POMOCNI, VRSTE_POMOCNI } from "@/lib/pomocni";
import { jeNedjelja } from "@/lib/praznici";
import { localDateStr } from "@/lib/format";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  DnevniPregled, SedmicnaMreza, PraznaCelija, UpisSvima, celijaStil, danKratko, zadaniDan, type Clan,
} from "@/components/tim/zajednicko";

const ZA_SVE = (["TEREN", "KANCELARIJA"] as const).map((v) => ({ v, label: POMOCNI[v].label, badge: POMOCNI[v].badge }));

const dan_ = (iso: string) => String(Number(iso.slice(8, 10)));

/** datumi moraju biti iz istog mjeseca (segment sedmice to garantuje) */
export function TimPomocni({ clanovi, datumi, naslov }: { clanovi: Clan[]; datumi: string[]; naslov: string }) {
  const [year, month] = datumi[0].split("-").map(Number);
  const [greska, setGreska] = useState("");
  const onSaveError = useCallback(() => setGreska("Upis šihte nije sačuvan. Provjeri internet i pokušaj ponovo."), []);
  const { sihte, loading, error, postavi } = useSihtePomocnih(year, month, onSaveError);
  const { zakljucan } = useZakljucavanje();
  const [izabrani, setIzabrani] = useState<string | null>(null);
  const [biranje, setBiranje] = useState<{ clan: Clan; datum: string } | null>(null);
  const [zaSve, setZaSve] = useState<VrstaPomocnog | null>(null);

  const dan = izabrani && datumi.includes(izabrani) ? izabrani : zadaniDan(datumi);
  const zakljucano = zakljucan(datumi[0]);
  const vrijednost = (id: string, d: string): VrstaPomocnog | undefined => sihte[id]?.[dan_(d)];
  const ceka = clanovi.filter((c) => !vrijednost(c.id, dan));
  const mozeZaSve = !zakljucano && dan <= localDateStr() && !jeNedjelja(dan) && ceka.length > 0;

  const upisi = (id: string, d: string, v: VrstaPomocnog | null) => {
    setGreska("");
    postavi(id, { [dan_(d)]: v });
  };
  const otvori = (clan: Clan, datum: string) => {
    if (zakljucano) setGreska("Mjesec je zaključan — izmjene nisu moguće.");
    else setBiranje({ clan, datum });
  };

  const zbir = (ids: readonly string[]) => {
    const sve = ids.flatMap((id) => datumi.map((d) => vrijednost(id, d)));
    return (["TEREN", "KANCELARIJA"] as const).map((v) => sve.filter((x) => x === v).length || "–");
  };

  if (error) return <p className="text-sm text-red-600 dark:text-red-400">Greška pri učitavanju šihte — provjeri internet i osvježi stranicu.</p>;
  if (loading) return <p className="text-sm text-gray-400">Učitavanje…</p>;

  return (
    <div className="space-y-3">
      {greska && <p role="alert" className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950 px-3 py-2 text-sm text-red-700 dark:text-red-300">{greska}</p>}

      <div className="md:hidden">
        <DnevniPregled
          clanovi={clanovi} datumi={datumi} dan={dan} onDan={setIzabrani}
          sazetak={(id) => { const v = vrijednost(id, dan); return v ? POMOCNI[v].label : null; }}
          onClan={(c) => otvori(c, dan)}
        />
      </div>

      <div className="hidden md:block">
        <SedmicnaMreza
          naslov={naslov} clanovi={clanovi} datumi={datumi} dan={dan} onDan={setIzabrani}
          zbirovi={{ naslovi: ["teren", "kanc."], red: (id) => zbir([id]), ukupno: zbir(clanovi.map((c) => c.id)) }}
          celija={(c, d) => {
            const v = vrijednost(c.id, d);
            const opis = `${c.ime}, ${danKratko(d)}`;
            if (!v) return <PraznaCelija d={d} opis={opis} onClick={() => otvori(c, d)} />;
            return (
              <button type="button" onClick={() => otvori(c, d)} aria-label={`${opis}: ${POMOCNI[v].label}`} className={`${celijaStil} ${POMOCNI[v].badge}`}>
                <b className="truncate text-[12.5px]">{POMOCNI[v].label}</b>
              </button>
            );
          }}
        />
      </div>

      {mozeZaSve && <UpisSvima broj={ceka.length} dan={dan} opcije={ZA_SVE} onIzbor={setZaSve} />}

      {biranje && (
        <Biranje
          naslov={`${biranje.clan.ime} · ${danKratko(biranje.datum)}`}
          izabrano={vrijednost(biranje.clan.id, biranje.datum)}
          onIzbor={(v) => { upisi(biranje.clan.id, biranje.datum, v); setBiranje(null); }}
          onZatvori={() => setBiranje(null)}
        />
      )}
      {zaSve && (
        <ConfirmModal
          msg={`Upisati „${POMOCNI[zaSve].label}“, ${danKratko(dan)}, za: ${ceka.map((c) => c.ime).join(", ")}?`}
          okLabel="Upiši" okColor="amber"
          onOk={() => { ceka.forEach((c) => upisi(c.id, dan, zaSve)); setZaSve(null); }}
          onCancel={() => setZaSve(null)}
        />
      )}
    </div>
  );
}

function Biranje({ naslov, izabrano, onIzbor, onZatvori }: {
  naslov: string;
  izabrano?: VrstaPomocnog;
  onIzbor: (v: VrstaPomocnog | null) => void;
  onZatvori: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onZatvori(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onZatvori]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 sm:p-4" onClick={onZatvori}>
      <div role="dialog" aria-modal="true" aria-label={naslov} onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xs rounded-t-2xl sm:rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl">
        <p className="mb-3 text-sm font-bold text-gray-900 dark:text-gray-50">{naslov}</p>
        <div className="grid grid-cols-2 gap-2">
          {VRSTE_POMOCNI.map((v, i) => (
            <button key={v} type="button" autoFocus={i === 0} aria-pressed={v === izabrano} onClick={() => onIzbor(v)}
              className={`rounded-xl px-3 py-3 text-sm font-semibold ${POMOCNI[v].badge} ${v === izabrano ? "ring-2 ring-green-700" : ""}`}>
              {POMOCNI[v].label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex justify-between">
          {izabrano
            ? <button type="button" onClick={() => onIzbor(null)} className="text-sm font-semibold text-red-600 dark:text-red-400">Briši</button>
            : <span />}
          <button type="button" onClick={onZatvori} className="text-sm text-gray-500 dark:text-gray-400">Odustani</button>
        </div>
      </div>
    </div>
  );
}
