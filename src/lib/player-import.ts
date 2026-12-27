import { PLAYER_TYPES, SMPL1_TEAMS } from "./validation";

/** One player row from an imported CSV / Excel sheet, checked and tidied. */
export interface ImportRow {
  name: string;
  mobile: string;
  role: string;
  age?: number;
  flat?: string;
  smpl1Team?: string;
  basePrice?: number;
}

export const MAX_IMPORT_ROWS = 500;

export const IMPORT_COLUMNS = ["Name", "Mobile", "Role", "Age", "Flat", "SMPL 1.0 Team", "Base Price"] as const;

export const IMPORT_EXAMPLE_ROWS: string[][] = [
  ["Amit Sharma", "9876543210", "Batsman", "28", "A-101", "SM KINGS", "2000"],
  ["Ravi Kumar", "9876543211", "Bowler", "31", "B-204", "", ""],
];

type Field = keyof ImportRow;

const HEADERS: Record<string, Field> = {
  name: "name", player: "name", playername: "name", fullname: "name",
  mobile: "mobile", mobilenumber: "mobile", phone: "mobile", contact: "mobile", number: "mobile", phonenumber: "mobile",
  role: "role", type: "role", playertype: "role", playingrole: "role", suggestedrole: "role",
  age: "age",
  flat: "flat", flatnumber: "flat", apartment: "flat",
  smpl1team: "smpl1Team", smpl10team: "smpl1Team", team: "smpl1Team", previousteam: "smpl1Team",
  baseprice: "basePrice", price: "basePrice", base: "basePrice",
};

const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");

/** A mobile typed in many ways ("+91 98765 43210", 9876543210.0) as the plain 10 digits, or "" if it isn't one. */
export function cleanMobile(raw: string): string {
  let digits = raw.trim().replace(/\.0+$/, "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : "";
}

function normalizeRole(raw: string): string | undefined {
  const wanted = key(raw);
  if (!wanted) return "All-Rounder";
  const aliases: Record<string, string> = { allrounder: "All-Rounder", wicketkeeper: "Wicket-Keeper", keeper: "Wicket-Keeper", batter: "Batsman", wk: "Wicket-Keeper" };
  return PLAYER_TYPES.find((type) => key(type) === wanted) ?? aliases[wanted];
}

/**
 * Checks the rows of an imported sheet. The first row is read as headers when it names a Name and a
 * Mobile column; otherwise columns are taken in the order Name, Mobile, Role, Age, Flat, SMPL 1.0 Team,
 * Base Price. Rows are checked all together: the caller gets every row or a list of row-numbered problems.
 */
export function parsePlayerImport(table: string[][]): { rows: ImportRow[]; errors: string[] } {
  const errors: string[] = [];
  const rows: ImportRow[] = [];
  const lines = table.map((cells, index) => ({ cells: cells.map((cell) => String(cell ?? "").trim()), number: index + 1 })).filter((line) => line.cells.some(Boolean));
  if (lines.length === 0) return { rows, errors: ["The file has no rows."] };

  let columns: (Field | undefined)[] = ["name", "mobile", "role", "age", "flat", "smpl1Team", "basePrice"];
  const header = lines[0].cells.map((cell) => HEADERS[key(cell)]);
  if (header.includes("name") && header.includes("mobile")) {
    columns = header;
    lines.shift();
  }
  if (lines.length > MAX_IMPORT_ROWS) return { rows, errors: [`That file has ${lines.length} players. Import at most ${MAX_IMPORT_ROWS} at a time.`] };

  const seen = new Map<string, number>();
  for (const { cells, number } of lines) {
    const get = (field: Field) => {
      const at = columns.indexOf(field);
      return at >= 0 ? (cells[at] ?? "") : "";
    };
    const name = get("name");
    const rawMobile = get("mobile");
    const mobile = cleanMobile(rawMobile);
    const role = normalizeRole(get("role"));
    const rawAge = get("age");
    const rawTeam = get("smpl1Team");
    const rawPrice = get("basePrice").replace(/[₹,\s]/g, "").replace(/\.0+$/, "");
    const problems: string[] = [];

    if (!name) problems.push("name is missing");
    else if (name.length > 80) problems.push("name is too long");
    if (!mobile) problems.push(rawMobile ? `"${rawMobile}" is not a valid 10-digit mobile number` : "mobile number is missing");
    else if (seen.has(mobile)) problems.push(`mobile ${mobile} is repeated (also on row ${seen.get(mobile)})`);
    if (!role) problems.push(`"${get("role")}" is not a playing role (${PLAYER_TYPES.join(", ")})`);
    const age = rawAge ? Number(rawAge.replace(/\.0+$/, "")) : undefined;
    if (age !== undefined && (!Number.isInteger(age) || age < 5 || age > 90)) problems.push(`"${rawAge}" is not a valid age`);
    const team = rawTeam ? SMPL1_TEAMS.find((candidate) => key(candidate) === key(rawTeam)) : undefined;
    if (rawTeam && !team) problems.push(`"${rawTeam}" is not an SMPL 1.0 team (${SMPL1_TEAMS.join(", ")})`);
    const basePrice = rawPrice ? Number(rawPrice) : undefined;
    if (basePrice !== undefined && (!Number.isInteger(basePrice) || basePrice < 1)) problems.push(`"${get("basePrice")}" is not a valid base price`);

    if (problems.length > 0) {
      errors.push(`Row ${number}: ${problems.join("; ")}.`);
      continue;
    }
    seen.set(mobile, number);
    rows.push({ name, mobile, role: role!, age, flat: get("flat").slice(0, 20) || undefined, smpl1Team: team, basePrice });
  }
  return { rows, errors };
}
