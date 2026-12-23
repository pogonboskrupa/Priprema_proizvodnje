import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";

export function SectionTitle({ id, title, meta, action }: { id: string; title: string; meta?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span aria-hidden className="h-4 w-1 rounded-full bg-green-600 dark:bg-green-500" />
      <h2 id={id} className="flex items-baseline gap-2 text-[15px] font-bold text-gray-800 dark:text-gray-100">
        {title}
        {meta && <span className="text-xs font-normal text-gray-400 dark:text-gray-500 first-letter:uppercase">{meta}</span>}
      </h2>
      {action && <span className="ml-auto">{action}</span>}
    </div>
  );
}

export function DetaljnoLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-green-700 dark:text-green-400 hover:underline">
      {children}<Icon name="arrow" className="w-3 h-3" />
    </Link>
  );
}

const bojaTrake = (pct: number) =>
  pct >= 100 ? "bg-green-700 dark:bg-green-500" : pct >= 75 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-orange-400";

export function ProgressBar({ pct, visina = "h-2" }: { pct: number; visina?: string }) {
  return (
    <div className={`${visina} w-full rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden`}
      role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full transition-all duration-500 ${bojaTrake(pct)}`} style={{ width: `${Math.min(pct, 100)}%` }} />
    </div>
  );
}

export function postotak(odradjeno: number, plan: number) {
  return plan > 0 ? (odradjeno / plan) * 100 : 0;
}
