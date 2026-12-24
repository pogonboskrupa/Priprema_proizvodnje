"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { useSumarije } from "@/hooks/useSumarije";
import { usePregledSektora, type Mjesec, type PodaciSektora } from "@/hooks/usePregledSektora";
import { saberi, type RedSumarije, type Zbir } from "@/lib/po-sumarijama";
import {
  aktivniProjektanti, brojProjektanata, brojUpisalih, danProvjere, stavkePaznje, type StavkaPaznje,
} from "@/lib/pregled-sektora";
import { kratkiNaziv } from "@/lib/sumarija";
import { fmtDateLong, fmtDateShort, localDateStr, monthYearLabel } from "@/lib/format";
import { fmtBroj } from "@/lib/sihtarica";
import { EVIDENCIJA_OD_DATUM } from "@/lib/godine";
import { Icon } from "@/components/Icon";
import { PlanTima } from "@/components/pregled/PlanTima";
import { AktivnostPoOdjelima } from "@/components/pregled/AktivnostPoOdjelima";
import { DetaljnoLink } from "@/components/pregled/zajednicko";

const PAZNJA_NAJVISE = 8;
const panel = "border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm";
const sitno = "text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400";

const kljucMjeseca = (m: Mjesec) => `${m.godina}-${String(m.mjesec).padStart(2, "0")}`;
const pomjeri = (m: Mjesec, n: number): Mjesec => {
  const d = new Date(m.godina, m.mjesec - 1 + n, 1);
  return { godina: d.getFullYear(), mjesec: d.getMonth() + 1 };
};
const tekuci = (): Mjesec => { const d = new Date(); return { godina: d.getFullYear(), mjesec: d.getMonth() + 1 }; };
const DANI = ["ned", "pon", "uto", "sri", "čet", "pet", "sub"] as const;
const opisDatuma = (iso: string) => `${DANI[new Date(`${iso}T12:00:00`).getDay()]} ${fmtDateShort(iso)}`;
const broj = (n: number, dec = 1) => (n > 0 ? fmtBroj(n, dec) : "–");

/** Početna Šefa sektora: brojke, šumarije (ili projektanti odabrane) i ono što kasni */
export function PregledSektora() {
  const { sumarijaId, setSumarija } = useAuth();
  const sumarije = useSumarije();
  const [mjesec, setMjesec] = useState<Mjesec>(tekuci);
  const { podaci, greska } = usePregledSektora(mjesec, sumarijaId);

  const naziv = sumarije.find((s) => s.id === sumarijaId)?.naziv;
  const dugmeMjeseca = "px-3 py-2 text-base font-bold text-gray-700 dark:text-gray-200 disabled:opacity-30";

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-gray-900 dark:text-gray-50">
            {sumarijaId ? (naziv ? kratkiNaziv(naziv) : "Šumarija") : "Pregled sektora"}
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{fmtDateLong(localDateStr())}</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2">
          <div role="group" aria-label="Šumarija" className="flex max-w-full overflow-x-auto rounded-full bg-gray-200/70 dark:bg-gray-800 p-1">
            {[{ id: null, naziv: "Sve šumarije" }, ...sumarije].map((s) => (
              <button key={s.id ?? ""} type="button" aria-pressed={sumarijaId === s.id} onClick={() => setSumarija(s.id)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-bold ${
                  sumarijaId === s.id ? "bg-white dark:bg-gray-950 text-green-900 dark:text-green-200 shadow-sm" : "text-gray-600 dark:text-gray-400"
                }`}>
                {kratkiNaziv(s.naziv)}
              </button>
            ))}
          </div>
          <div className={`${panel} flex items-center rounded-xl`}>
            <button type="button" aria-label="Prethodni mjesec" className={dugmeMjeseca}
              disabled={`${kljucMjeseca(mjesec)}-01` <= EVIDENCIJA_OD_DATUM} onClick={() => setMjesec((m) => pomjeri(m, -1))}>‹</button>
            <span className="min-w-32 text-center text-sm font-bold capitalize text-gray-900 dark:text-gray-50">{monthYearLabel(mjesec.godina, mjesec.mjesec)}</span>
            <button type="button" aria-label="Sljedeći mjesec" className={dugmeMjeseca}
              disabled={kljucMjeseca(mjesec) >= kljucMjeseca(tekuci())} onClick={() => setMjesec((m) => pomjeri(m, 1))}>›</button>
          </div>
        </div>
      </header>

      {greska && (
        <p role="status" className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 px-4 py-2.5 text-sm text-amber-800 dark:text-amber-200">
          Podaci nisu učitani — provjeri internet. Stranica se osvježava sama kad veza proradi.
        </p>
      )}

      {podaci
        ? <Sadrzaj podaci={podaci} sumarijaId={sumarijaId} mjesec={mjesec} onOtvori={setSumarija} />
        : !greska && (
          <div aria-hidden className="space-y-4">
            <div className="h-32 animate-pulse rounded-2xl bg-gray-200/70 dark:bg-gray-800/70" />
            <div className="h-64 animate-pulse rounded-2xl bg-gray-200/70 dark:bg-gray-800/70" />
          </div>
        )}
    </div>
  );
}

function Sadrzaj({ podaci, sumarijaId, mjesec, onOtvori }: {
  podaci: PodaciSektora;
  sumarijaId: string | null;
  mjesec: Mjesec;
  onOtvori: (id: string) => void;
}) {
  const danas = localDateStr();
  const dan = danProvjere(danas);
  const redovi = sumarijaId ? podaci.redovi.filter((r) => r.sumarija.id === sumarijaId) : podaci.redovi;
  const zbir = saberi(redovi.map((r) => r.zbir));
  const projektanti = redovi.flatMap(aktivniProjektanti);
  const prosli = kljucMjeseca(pomjeri(tekuci(), -1));
  const paznja = stavkePaznje({
    redovi,
    zadnji: podaci.zadnji,
    danas,
    planHa: Object.fromEntries(podaci.plan.map((p) => [p.korisnikId, p.planHa])),
    zakljucano: podaci.zakljucano,
    prosliMjesec: `${prosli}-01` >= EVIDENCIJA_OD_DATUM ? prosli : null,
    opisDatuma,
    bezProjektanta: podaci.bezProjektanta,
  });
  const kasne = paznja.filter((s) => s.hitno).length;
  const zaMjesec = kljucMjeseca(mjesec) === kljucMjeseca(tekuci()) ? "ovaj mjesec" : monthYearLabel(mjesec.godina, mjesec.mjesec);

  return (
    <>
      {/* razmak od 1px na tamnijoj podlozi = linije između brojki */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-200 dark:bg-gray-800 shadow-sm">
        <Brojka naslov="Doznaka" vrijednost={fmtBroj(zbir.ha, 1)} jedinica="ha" opis={zaMjesec} />
        <Brojka naslov="Stabala" vrijednost={fmtBroj(zbir.stabala, 0)} opis={zaMjesec} />
        <Brojka naslov="Vlake" vrijednost={fmtBroj(zbir.km, 1)} jedinica="km" opis={zaMjesec} />
        <Brojka naslov={dan === danas ? "Upisalo danas" : `Upisalo ${opisDatuma(dan)}`}
          vrijednost={String(brojUpisalih(projektanti, podaci.zadnji, dan))} jedinica={`/ ${projektanti.length}`}
          opis={kasne ? `${kasne} kasni s unosom` : "niko ne kasni"} />
      </dl>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <section className={`${panel} rounded-2xl p-4`} aria-labelledby="tabela-naslov">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="tabela-naslov" className="text-base font-bold text-gray-900 dark:text-gray-50">{sumarijaId ? "Projektanti" : "Šumarije"}</h2>
            <DetaljnoLink href="/izvjestaji?tab=sumarije">Izvještaj po šumarijama</DetaljnoLink>
          </div>
          {sumarijaId
            ? <TabelaProjektanata red={redovi[0]} zadnji={podaci.zadnji} dan={dan} />
            : <TabelaSumarija redovi={redovi} zadnji={podaci.zadnji} dan={dan} onOtvori={onOtvori} ukupno={zbir} />}
        </section>
        <TrebaPaznju stavke={paznja} onOtvori={onOtvori} />
      </div>

      {sumarijaId && (
        <>
          <AktivnostPoOdjelima odjeli={podaci.odjeli} naslov="Aktivnost po odjelima" meta={monthYearLabel(mjesec.godina, mjesec.mjesec)} />
          <PlanTima redovi={podaci.plan} godina={new Date().getFullYear()} />
        </>
      )}
    </>
  );
}

function Brojka({ naslov, vrijednost, jedinica, opis }: { naslov: string; vrijednost: string; jedinica?: string; opis: string }) {
  return (
    <div className="bg-white dark:bg-gray-900 px-4 py-4 sm:px-5">
      <dt className={sitno}>{naslov}</dt>
      <dd className="mt-1">
        <span className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-gray-900 dark:text-gray-50">{vrijednost}</span>
        {jedinica && <span className="ml-1 text-base font-semibold text-gray-500 dark:text-gray-400">{jedinica}</span>}
        <span className="mt-1 block text-[13px] text-gray-500 dark:text-gray-400">{opis}</span>
      </dd>
    </div>
  );
}

const th = `px-2 py-2 text-right ${sitno}`;
const td = "px-2 py-3 text-right tabular-nums text-gray-800 dark:text-gray-100";

function Tabela({ prva, children, chevron }: { prva: string; children: ReactNode; chevron?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 dark:border-gray-800">
            <th scope="col" className={`px-2 py-2 text-left ${sitno}`}>{prva}</th>
            <th scope="col" className={th}>ha</th>
            <th scope="col" className={`${th} max-sm:hidden`}>Stabala</th>
            <th scope="col" className={`${th} max-sm:hidden`}>Vlake km</th>
            <th scope="col" className={th}>Danas</th>
            {chevron && <th><span className="sr-only">Otvori</span></th>}
          </tr>
        </thead>
        {children}
      </table>
    </div>
  );
}

function Brojevi({ zbir }: { zbir: Zbir }) {
  return (
    <>
      <td className={td}>{broj(zbir.ha)}</td>
      <td className={`${td} max-sm:hidden`}>{broj(zbir.stabala, 0)}</td>
      <td className={`${td} max-sm:hidden`}>{broj(zbir.km)}</td>
    </>
  );
}

function Znacka({ dobro, children }: { dobro: boolean; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${
      dobro ? "bg-green-100 dark:bg-green-900/60 text-green-800 dark:text-green-200" : "bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200"
    }`}>{children}</span>
  );
}

function TabelaSumarija({ redovi, zadnji, dan, onOtvori, ukupno }: {
  redovi: readonly RedSumarije[];
  zadnji: PodaciSektora["zadnji"];
  dan: string;
  onOtvori: (id: string) => void;
  ukupno: Zbir;
}) {
  const svi = redovi.flatMap(aktivniProjektanti);
  return (
    <Tabela prva="Šumarija" chevron>
      <tbody>
        {redovi.map((r) => {
          const tim = aktivniProjektanti(r);
          const vodeci = tim.filter((k) => k.role === "admin").map((k) => k.fullName || k.ime).join(", ");
          const n = brojUpisalih(tim, zadnji, dan);
          return (
            <tr key={r.sumarija.id} onClick={() => onOtvori(r.sumarija.id)}
              className="cursor-pointer border-b border-gray-100 dark:border-gray-800 hover:bg-green-50/60 dark:hover:bg-green-950/30">
              <th scope="row" className="px-2 py-3 text-left">
                <button type="button" className="text-left font-bold text-gray-900 dark:text-gray-50 focus:outline-none focus-visible:underline">{kratkiNaziv(r.sumarija.naziv)}</button>
                <span className="block text-[13px] font-normal text-gray-500 dark:text-gray-400">{vodeci || "bez vodećeg"} · {brojProjektanata(tim.length)}</span>
              </th>
              <Brojevi zbir={r.zbir} />
              <td className={td}><Znacka dobro={tim.length > 0 && n === tim.length}>{n} / {tim.length}</Znacka></td>
              <td className="pr-1 text-right text-gray-400"><Icon name="arrow" className="inline h-3.5 w-3.5" /></td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="bg-gray-50 dark:bg-gray-800/60 font-bold">
          <th scope="row" className="px-2 py-3 text-left text-gray-900 dark:text-gray-50">Sektor</th>
          <Brojevi zbir={ukupno} />
          <td className={td}>{brojUpisalih(svi, zadnji, dan)} / {svi.length}</td>
          <td />
        </tr>
      </tfoot>
    </Tabela>
  );
}

function TabelaProjektanata({ red, zadnji, dan }: { red?: RedSumarije; zadnji: PodaciSektora["zadnji"]; dan: string }) {
  if (!red || red.projektanti.length === 0) return <p className="py-4 text-sm text-gray-500 dark:text-gray-400">Šumarija još nema projektanata.</p>;
  return (
    <Tabela prva="Projektant">
      <tbody>
        {red.projektanti.map(({ korisnik: k, zbir }) => {
          const z = zadnji[k.id]?.datum;
          const upisao = !!z && z >= dan;
          return (
            <tr key={k.id} className="border-b border-gray-100 dark:border-gray-800">
              <th scope="row" className="px-2 py-3 text-left">
                <span className="font-bold text-gray-900 dark:text-gray-50">{k.fullName || k.ime}</span>
                {k.role === "admin" && <span className="block text-[13px] font-normal text-gray-500 dark:text-gray-400">Vodeći projektant</span>}
              </th>
              <Brojevi zbir={zbir} />
              <td className={td}>
                {k.arhiviran ? "–" : <Znacka dobro={upisao}>{upisao ? "✓" : z ? fmtDateShort(z) : "nema"}</Znacka>}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="bg-gray-50 dark:bg-gray-800/60 font-bold">
          <th scope="row" className="px-2 py-3 text-left text-gray-900 dark:text-gray-50">Ukupno</th>
          <Brojevi zbir={red.zbir} />
          <td />
        </tr>
      </tfoot>
    </Tabela>
  );
}

function TrebaPaznju({ stavke, onOtvori }: { stavke: StavkaPaznje[]; onOtvori: (id: string) => void }) {
  const [sve, setSve] = useState(false);
  const vidljive = sve ? stavke : stavke.slice(0, PAZNJA_NAJVISE);
  const red = "flex w-full gap-3 py-3 text-left";
  return (
    <section className={`${panel} rounded-2xl p-4`} aria-labelledby="paznja-naslov">
      <h2 id="paznja-naslov" className="text-base font-bold text-gray-900 dark:text-gray-50">Treba pažnju</h2>
      {stavke.length === 0 && <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">Sve je uredno.</p>}
      <ul className="divide-y divide-gray-100 dark:divide-gray-800">
        {vidljive.map((s) => {
          const id = s.sumarijaId;
          const tijelo = (
            <>
              <span aria-hidden className={`mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full ${s.hitno ? "bg-red-600" : "bg-amber-500"}`} />
              <span className="min-w-0">
                <span className="block text-sm font-bold text-gray-900 dark:text-gray-50">{s.naslov}</span>
                <span className="block text-[13px] text-gray-500 dark:text-gray-400">{s.opis}</span>
              </span>
            </>
          );
          return (
            <li key={s.kljuc}>
              {s.href ? <Link href={s.href} className={red}>{tijelo}</Link>
                : id ? <button type="button" className={red} onClick={() => onOtvori(id)}>{tijelo}</button>
                : <div className={red}>{tijelo}</div>}
            </li>
          );
        })}
      </ul>
      {stavke.length > PAZNJA_NAJVISE && (
        <button type="button" onClick={() => setSve((v) => !v)} className="mt-1 text-sm font-semibold text-green-800 dark:text-green-300">
          {sve ? "Prikaži manje" : `Prikaži sve (${stavke.length})`}
        </button>
      )}
    </section>
  );
}
