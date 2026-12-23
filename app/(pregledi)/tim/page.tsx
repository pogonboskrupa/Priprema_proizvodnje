"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useRadPoProjektantima } from "@/hooks/useRadPoProjektantima";
import { useSumarije } from "@/hooks/useSumarije";
import { useIzvjestajPostavke } from "@/hooks/useIzvjestajPostavke";
import { getPomocniRadnici } from "@/lib/db";
import type { PomocniRadnik } from "@/lib/types";
import { jeSuperAdmin, kratkiNaziv, sumarijaOd } from "@/lib/sumarija";
import { poredaj } from "@/lib/izvjestaj-postavke";
import { punoIme } from "@/lib/pomocni";
import {
  segmentSedmice, sljedeciSegment, prethodniSegment, datumiSegmenta, sedmicniRedovi, nazivDana, rasponLabel,
} from "@/lib/sedmicni";
import { EVIDENCIJA_OD_DATUM } from "@/lib/godine";
import { localDateStr } from "@/lib/format";
import { Icon } from "@/components/Icon";
import { TimProjektanti } from "@/components/tim/TimProjektanti";
import { TimPomocni } from "@/components/tim/TimPomocni";

const PRIKAZI = [
  { id: "projektanti", label: "Projektanti" },
  { id: "pomocni", label: "Pomoćni radnici" },
  { id: "soferi", label: "Šoferi" },
] as const;
type Prikaz = (typeof PRIKAZI)[number]["id"];

const dugme = "rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-3 py-2 text-sm font-bold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-35";

export default function TimPage() {
  const { session, loading } = useAuth();
  const router = useRouter();
  const smije = session?.role === "admin" && !jeSuperAdmin(session);

  useEffect(() => {
    if (loading) return;
    if (!session) router.replace("/login/");
    else if (!smije) router.replace("/");
  }, [loading, session, smije, router]);

  return smije ? <Tim /> : <p className="text-sm text-gray-400">Učitavanje…</p>;
}

function Tim() {
  const { session } = useAuth();
  const [seg, setSeg] = useState(() => segmentSedmice(new Date()));
  const [prikaz, setPrikaz] = useState<Prikaz>("projektanti");
  const kraj = useMemo(() => {
    const d = new Date(seg.do_);
    d.setHours(23, 59, 59, 999);
    return d;
  }, [seg]);
  const { podaci, loading, err } = useRadPoProjektantima(seg.od, kraj);
  const { postavke } = useIzvjestajPostavke();
  const sumarije = useSumarije();
  const [radnici, setRadnici] = useState<PomocniRadnik[] | null>(null);
  const [greskaRadnika, setGreskaRadnika] = useState(false);
  const [greskaIzvoza, setGreskaIzvoza] = useState("");

  useEffect(() => {
    let otkazano = false;
    getPomocniRadnici()
      .then((r) => { if (!otkazano) setRadnici(r); })
      .catch(() => { if (!otkazano) setGreskaRadnika(true); });
    return () => { otkazano = true; };
  }, []);

  const datumi = useMemo(() => datumiSegmenta(seg, podaci?.unosi ?? []), [seg, podaci]);
  const poredani = useMemo(() => (podaci ? poredaj(podaci.korisnici, postavke.redoslijed) : []), [podaci, postavke.redoslijed]);
  // vodeći (ulogovani) prvi, ostali po redoslijedu iz izvještaja
  const projektanti = useMemo(
    () => [...poredani]
      .sort((a, b) => Number(b.id === session?.userId) - Number(a.id === session?.userId))
      .map((k) => ({ id: k.id, ime: `${k.fullName || k.ime}${k.id === session?.userId ? " (ti)" : ""}` })),
    [poredani, session?.userId],
  );
  const pomocni = useMemo(
    () => (radnici ?? [])
      .filter((r) => r.aktivan && !!r.sofer === (prikaz === "soferi"))
      .map((r) => ({ id: r.id, ime: punoIme(r) })),
    [radnici, prikaz],
  );

  const naziv = sumarije.find((s) => session && s.id === sumarijaOd(session))?.naziv;
  const prije = localDateStr(seg.od) <= EVIDENCIJA_OD_DATUM;
  const poslije = localDateStr(sljedeciSegment(seg).od) > localDateStr();

  async function izveziWord() {
    setGreskaIzvoza("");
    try {
      const [{ sedmicniDocx }, { preuzmiFajl }] = await Promise.all([import("@/lib/word-izvjestaj"), import("@/lib/export")]);
      const blob = await sedmicniDocx({
        redovi: sedmicniRedovi(poredani.filter((k) => k.role !== "admin"), podaci?.unosi ?? [], datumi),
        postavke, orijentacija: "portrait",
        naziviDana: datumi.map(nazivDana),
        naslov: ["SEDMIČNI IZVJEŠTAJ O RADU", `${rasponLabel(datumi)} godine`],
      });
      preuzmiFajl(blob, `Sedmicni_izvjestaj_${datumi[0] ?? ""}.docx`);
    } catch {
      setGreskaIzvoza("Word fajl nije napravljen. Pokušaj ponovo.");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 dark:text-gray-50">Tim</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">{naziv ? `${kratkiNaziv(naziv)} · ` : ""}{rasponLabel(datumi)}</p>
        </div>
        <div className="flex gap-2">
          <button type="button" aria-label="Prethodna sedmica" disabled={prije} onClick={() => setSeg(prethodniSegment)} className={dugme}>‹</button>
          <button type="button" onClick={() => setSeg(segmentSedmice(new Date()))} className={dugme}>Ova sedmica</button>
          <button type="button" aria-label="Sljedeća sedmica" disabled={poslije} onClick={() => setSeg(sljedeciSegment)} className={dugme}>›</button>
          {prikaz === "projektanti" && (
            <button type="button" disabled={loading || !podaci} onClick={izveziWord} className={`${dugme} inline-flex items-center gap-1.5`}>
              <Icon name="download" className="h-4 w-4" />Word
            </button>
          )}
        </div>
      </div>

      <div role="group" aria-label="Prikaz tima" className="inline-flex max-w-full overflow-x-auto rounded-full bg-gray-200/70 dark:bg-gray-800 p-1">
        {PRIKAZI.map((p) => (
          <button key={p.id} type="button" aria-pressed={prikaz === p.id} onClick={() => setPrikaz(p.id)}
            className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-bold ${
              prikaz === p.id ? "bg-white dark:bg-gray-950 text-green-900 dark:text-green-200 shadow-sm" : "text-gray-600 dark:text-gray-400"
            }`}>
            {p.label}
          </button>
        ))}
      </div>

      {(err || greskaIzvoza) && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{err || greskaIzvoza}</p>}

      {prikaz === "projektanti" ? (
        !podaci || loading
          ? <p className="text-sm text-gray-400">Učitavanje…</p>
          : <TimProjektanti clanovi={projektanti} unosi={podaci.unosi} datumi={datumi} />
      ) : greskaRadnika ? (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">Greška pri učitavanju radnika — provjeri internet i osvježi stranicu.</p>
      ) : !radnici ? (
        <p className="text-sm text-gray-400">Učitavanje…</p>
      ) : pomocni.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Nema aktivnih na listi. <Link href="/pomocni-radnici" className="font-bold text-green-800 dark:text-green-300 underline">Dodaj u „Pomoćni radnici“</Link>
        </p>
      ) : (
        <TimPomocni clanovi={pomocni} datumi={datumi} naslov={prikaz === "soferi" ? "Šofer" : "Radnik"} />
      )}
    </div>
  );
}
