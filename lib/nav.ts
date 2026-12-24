import type { Session } from "@/lib/auth";
import type { IconName } from "@/components/Icon";

export interface NavItem {
  href: string;
  label: string;
  /** Kratki naziv za donju traku na mobitelu */
  short?: string;
  desc: string;
  icon: IconName;
  /** Dodatne putanje koje označavaju ovu stavku kao aktivnu (npr. podstranice) */
  match?: readonly string[];
}

const I = {
  pocetna: { href: "/", label: "Početna", desc: "Pregled mjeseca", icon: "home" },
  pregled: { href: "/", label: "Pregled", desc: "Cijeli sektor", icon: "home" },
  danas: { href: "/", label: "Danas", desc: "Današnji upis i zbir", icon: "sun" },
  unosUcinka: { href: "/unos-ucinka", label: "Unos učinka", short: "Učinak", desc: "Dnevni unos za sve projektante", icon: "users" },
  tim: { href: "/tim", label: "Tim", desc: "Sedmica tima, unos učinka i pomoćni radnici", icon: "users", match: ["/unos-ucinka", "/pomocni-radnici"] },
  // Kalendar je pogled unutar Šihtarice, Statistika unutar Izvještaja (vidi lib/pregledi.ts)
  sihtarica: { href: "/sihtarica", label: "Šihtarica", desc: "Dani u mjesecu, GO i kalendar", icon: "sheet", match: ["/kalendar"] },
  evidencijaRada: { href: "/kalendar", label: "Evidencija rada", short: "Evidencija", desc: "Evidencija svih i šihtarica", icon: "calendar", match: ["/sihtarica"] },
  izvjestaji: { href: "/izvjestaji", label: "Izvještaji", desc: "Sedmično, mjesečno i godišnje", icon: "chart" },
  izvjestajiAdmin: { href: "/izvjestaji", label: "Izvještaji", desc: "Izvještaji i statistika", icon: "chart", match: ["/statistika"] },
  izvjestajiSektor: { href: "/izvjestaji", label: "Izvještaji", desc: "Izvještaji, statistika i kalendar", icon: "chart", match: ["/statistika", "/kalendar"] },
  planDoznake: { href: "/odjeli", label: "Plan doznake", desc: "Odjeli, plan sječe i realizacija", icon: "tree", match: ["/plan", "/realizacija", "/arhiva", "/odjel"] },
  elaborat: { href: "/elaborat", label: "Elaborat", desc: "Drvna masa i prirast po odsjecima", icon: "book" },
  mojiOdjeli: { href: "/moji-odjeli", label: "Moji odjeli", desc: "Moji odjeli i rješenja", icon: "map" },
  pomocniRadnici: { href: "/pomocni-radnici", label: "Pomoćni radnici", short: "Radnici", desc: "Evidencija pomoćnih radnika", icon: "hardhat" },
  postavke: { href: "/postavke", label: "Postavke", desc: "Profil i PIN", icon: "gear" },
} satisfies Record<string, NavItem>;

export interface RoleNav {
  /** Redoslijed u gornjem i bočnom meniju */
  all: NavItem[];
  /** Stavke donje trake na mobitelu (uz dugme ＋ do 3); ostalo ide u "Više" */
  primary: NavItem[];
}

// "Unos rada" nije u meniju: upis ide kroz dugme ＋, a puna forma (/unos) se otvara iz njega
export function navFor(ses: Pick<Session, "role" | "operater" | "sihter" | "sumarijaId"> | null): RoleNav {
  // vodeći projektant šumarije (admin s šumarijom) vodi i vlastitu evidenciju rada
  if (ses?.role === "admin" && ses.sumarijaId) {
    return {
      all: [I.pocetna, I.tim, I.sihtarica, I.planDoznake, I.izvjestajiAdmin, I.elaborat, I.postavke],
      primary: [I.pocetna, I.tim, I.sihtarica],
    };
  }
  // Šef sektora samo pregleda: nema vlastitu evidenciju ni unos za druge
  if (ses?.role === "admin") {
    return {
      all: [I.pregled, I.planDoznake, I.izvjestajiSektor, I.elaborat, I.postavke],
      primary: [I.pregled, I.planDoznake, I.izvjestajiSektor, I.postavke],
    };
  }
  if (ses?.sihter) {
    const all = [I.danas, ...(ses.operater ? [I.unosUcinka] : []), I.evidencijaRada, I.izvjestaji, I.mojiOdjeli, I.elaborat, I.postavke];
    return { all, primary: [I.danas, I.evidencijaRada, I.izvjestaji] };
  }
  const all = [I.danas, ...(ses?.operater ? [I.unosUcinka] : []), I.sihtarica, I.izvjestaji, ...(ses?.operater ? [I.pomocniRadnici] : []), I.mojiOdjeli, I.elaborat, I.postavke];
  return {
    all,
    primary: ses?.operater ? [I.danas, I.unosUcinka, I.sihtarica] : [I.danas, I.sihtarica, I.izvjestaji],
  };
}

export function isActive(path: string, href: string): boolean {
  const p = path.replace(/\/$/, "") || "/";
  return href === "/" ? p === "/" : p === href || p.startsWith(href + "/");
}

/** Stavka menija je aktivna na svojoj putanji i na putanjama iz `match` */
export const jeAktivna = (path: string, item: NavItem): boolean =>
  isActive(path, item.href) || !!item.match?.some((m) => isActive(path, m));
