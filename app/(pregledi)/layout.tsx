"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { Icon } from "@/components/Icon";
import { isActive } from "@/lib/nav";
import { podTabovi } from "@/lib/pregledi";

// Grupisane stranice (Šihtarica/Kalendar, Izvještaji/Statistika, Tim/učinak/pomoćni); URL-ovi su ostali isti
export default function PreglediLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { session } = useAuth();
  const tabovi = session ? podTabovi(session, path) : [];
  return (
    <div>
      {tabovi.length > 0 && (
        // podcrtani stil: stranice ispod imaju vlastite "pill" tabove, pa se nivoi razlikuju
        <nav aria-label="Pogledi" className="print:hidden mb-5 flex gap-1 overflow-x-auto border-b border-gray-200 dark:border-gray-800">
          {tabovi.map((t) => {
            const aktivan = isActive(path, t.href);
            return (
              <Link key={t.href} href={t.href} aria-current={aktivan ? "page" : undefined}
                className={`-mb-px inline-flex items-center gap-1.5 whitespace-nowrap border-b-[3px] px-3 py-2.5 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-green-600 ${
                  aktivan
                    ? "border-green-800 dark:border-green-400 text-green-900 dark:text-green-200"
                    : "border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                }`}>
                <Icon name={t.icon} className="h-4 w-4" />{t.label}
              </Link>
            );
          })}
        </nav>
      )}
      {children}
    </div>
  );
}
