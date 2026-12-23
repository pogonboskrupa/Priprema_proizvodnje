import type { Session } from "@/lib/auth";
import type { IconName } from "@/components/Icon";
import { jeSuperAdmin } from "@/lib/sumarija";
import { isActive } from "@/lib/nav";

export interface PodTab {
  href: string;
  label: string;
  icon: IconName;
}

const SIHTARICA: PodTab = { href: "/sihtarica", label: "Šihtarica", icon: "sheet" };
const KALENDAR: PodTab = { href: "/kalendar", label: "Kalendar", icon: "calendar" };
const EVIDENCIJA: PodTab = { href: "/kalendar", label: "Evidencija rada", icon: "calendar" };
const IZVJESTAJI: PodTab = { href: "/izvjestaji", label: "Izvještaji", icon: "chart" };
const STATISTIKA: PodTab = { href: "/statistika", label: "Statistika", icon: "pie" };
const TIM: PodTab = { href: "/tim", label: "Sedmica", icon: "users" };
const UCINAK: PodTab = { href: "/unos-ucinka", label: "Unos učinka", icon: "pencil" };
const POMOCNI: PodTab = { href: "/pomocni-radnici", label: "Pomoćni radnici", icon: "hardhat" };

type Korisnik = Pick<Session, "role" | "sihter" | "sumarijaId">;

/** Podtabovi iznad stranice: isti raspored kao grupisanje u meniju (lib/nav.ts) */
function grupe(ses: Korisnik): PodTab[][] {
  // Šef sektora nema Šihtaricu, pa mu Kalendar ide uz Izvještaje
  if (jeSuperAdmin(ses)) return [[IZVJESTAJI, STATISTIKA, KALENDAR]];
  const evidencija = ses.sihter ? [EVIDENCIJA, SIHTARICA] : [SIHTARICA, KALENDAR];
  // vodeći projektant: unos učinka i pomoćni radnici su podtabovi "Tima"
  if (ses.role === "admin") return [evidencija, [IZVJESTAJI, STATISTIKA], [TIM, UCINAK, POMOCNI]];
  return [evidencija, [IZVJESTAJI]];
}

/** Grupa koja sadrži putanju; prazno kad nema šta birati */
export function podTabovi(ses: Korisnik, path: string): PodTab[] {
  const grupa = grupe(ses).find((g) => g.some((t) => isActive(path, t.href)));
  return grupa && grupa.length > 1 ? grupa : [];
}
