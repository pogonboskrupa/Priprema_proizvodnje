"use client";
import Link from "next/link";
import { useGodinaPlana } from "@/context/GodinaPlanaContext";
import { fmtDate } from "@/lib/format";
import { godinaSjece } from "@/lib/plan-sjece";
import { Icon } from "@/components/Icon";

export function BravaObavijest() {
  const { godina, brava } = useGodinaPlana();
  const b = brava(godina);
  if (!b) return null;
  return (
    <p className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-200">
      <Icon name="lock" className="h-4 w-4 flex-shrink-0" />
      Plan za sječu {godinaSjece(godina)} je zaključan {fmtDate(b.datum)} i služi samo za pregled.
      <Link href="/arhiva" className="font-semibold text-green-800 dark:text-green-300 underline">Arhiva godina</Link>
    </p>
  );
}
