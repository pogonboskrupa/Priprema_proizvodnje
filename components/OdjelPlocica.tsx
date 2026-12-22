/** Odjel kao oznaka na terenu: veliki broj, ispod GJ. Isti izgled svuda gdje se odjel bira ili prikazuje. */
export function OdjelPlocica({ broj, gj, mala = false }: { broj: string; gj?: string; mala?: boolean }) {
  return (
    <span
      className={`inline-flex flex-col items-center justify-center rounded-md border-2 border-green-800 dark:border-green-600 bg-white dark:bg-gray-950 shadow-[inset_0_0_0_2px_var(--color-gray-100)] dark:shadow-none ${
        mala ? "min-w-12 h-11 px-1.5" : "min-w-16 h-14 px-2"
      }`}
    >
      <b className={`font-extrabold leading-none text-green-800 dark:text-green-300 ${mala ? "text-base" : "text-xl"}`}>{broj}</b>
      {gj && (
        <span className="mt-0.5 max-w-[5.5rem] truncate text-[9px] font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{gj}</span>
      )}
    </span>
  );
}
