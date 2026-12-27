"use client";

import { useRef, useState } from "react";
import { parseCsv, downloadText, toCsv } from "@/lib/csv";
import { IMPORT_COLUMNS, IMPORT_EXAMPLE_ROWS } from "@/lib/player-import";
import { ghost, primary, type CallFn } from "./shared";

interface Preview {
  total: number;
  added: number;
  linked: number;
  skipped: { name: string; mobile: string; reason: string }[];
}

/** Organiser-only fallback: load players from a CSV or Excel file when registration didn't reach everyone. */
export function ImportPlayers({ auctionId, busy, call }: { auctionId: string; busy: boolean; call: CallFn }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function reset() {
    setRows(null);
    setFileName("");
    setPreview(null);
    setErrors([]);
    if (input.current) input.current.value = "";
  }

  async function check(table: string[][]) {
    setWorking(true);
    try {
      const response = await fetch(`/api/auctions/${auctionId}/players/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows: table, dryRun: true }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setErrors(data.errors ?? [data.error ?? "Couldn't check that file."]);
        return;
      }
      setPreview(data as Preview);
    } catch {
      setErrors(["Network error. Please try again."]);
    } finally {
      setWorking(false);
    }
  }

  async function pick(file?: File) {
    if (!file) return;
    reset();
    setNote(null);
    setFileName(file.name);
    if (file.size > 5 * 1024 * 1024) return setErrors(["That file is too large (5 MB at most)."]);
    const lower = file.name.toLowerCase();
    let table: string[][];
    try {
      if (lower.endsWith(".xlsx")) {
        const { readSheet } = await import("read-excel-file/browser");
        const data = await readSheet(file);
        table = data.map((row) => row.map((cell) => (cell instanceof Date ? "" : cell == null ? "" : String(cell))));
      } else if (lower.endsWith(".csv") || lower.endsWith(".txt") || lower.endsWith(".tsv")) {
        table = parseCsv(await file.text());
      } else {
        return setErrors(["Use a .csv or .xlsx file. For an older .xls or a Numbers file, save it as .xlsx or .csv first."]);
      }
    } catch {
      return setErrors(["Couldn't read that file. Save it as .xlsx or .csv and try again."]);
    }
    setRows(table);
    await check(table);
  }

  async function runImport() {
    if (!rows) return;
    const result = await call("players/import", { rows });
    if (result.ok) {
      const d = result.data as unknown as Preview;
      setNote(`Added ${d.added} player${d.added === 1 ? "" : "s"}${d.skipped.length ? `, skipped ${d.skipped.length} already in the auction` : ""}.`);
      reset();
      setOpen(false);
    } else if (result.data.errors) setErrors(result.data.errors);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setOpen(!open)} className={ghost} data-testid="import-players-toggle">
          {open ? "Close" : "⬆ Import players (CSV / Excel)"}
        </button>
        {note && <span className="text-sm text-emerald-300">{note}</span>}
      </div>
      {open && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4" data-testid="import-players-panel">
          <p className="text-xs text-white/50">
            Backup for when someone couldn&apos;t register: add players from a <b>.csv</b> or <b>.xlsx</b> file. Columns: <b>{IMPORT_COLUMNS.join(", ")}</b>. Name and Mobile are required; Role defaults to All-Rounder and Base Price to the auction&apos;s base price. A mobile that is already registered is linked to that account, so their photo and stats show up. Nothing is added unless every row is valid.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={input} type="file" accept=".csv,.tsv,.txt,.xlsx" onChange={(event) => void pick(event.target.files?.[0])} className="max-w-full text-xs text-white/70 file:mr-3 file:rounded-lg file:border-0 file:bg-white/10 file:px-3 file:py-2 file:text-sm file:text-white/80" data-testid="import-players-file" />
            <button onClick={() => downloadText("smpl-players-template.csv", toCsv([[...IMPORT_COLUMNS], ...IMPORT_EXAMPLE_ROWS]))} className="text-xs text-emerald-300 underline-offset-2 hover:underline">
              Download template
            </button>
          </div>
          {working && <p className="text-xs text-white/50">Checking {fileName}…</p>}
          {errors.length > 0 && (
            <ul className="space-y-0.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200" data-testid="import-players-errors">
              {errors.map((message) => <li key={message}>{message}</li>)}
            </ul>
          )}
          {preview && (
            <div className="space-y-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.04] p-3 text-sm" data-testid="import-players-preview">
              <p>
                <b>{fileName}</b>: {preview.total} row{preview.total === 1 ? "" : "s"} checked. <b className="text-emerald-300">{preview.added}</b> will be added
                {preview.linked > 0 && <> ({preview.linked} matched to registered players)</>}
                {preview.skipped.length > 0 && <>, {preview.skipped.length} skipped</>}.
              </p>
              {preview.skipped.length > 0 && (
                <ul className="space-y-0.5 text-xs text-white/50">
                  {preview.skipped.slice(0, 10).map((item) => <li key={item.mobile}>{item.name} ({item.mobile}): {item.reason}</li>)}
                  {preview.skipped.length > 10 && <li>…and {preview.skipped.length - 10} more</li>}
                </ul>
              )}
              <div className="flex gap-2">
                <button disabled={busy || preview.added === 0} onClick={() => void runImport()} className={primary} data-testid="import-players-confirm">
                  Add {preview.added} player{preview.added === 1 ? "" : "s"}
                </button>
                <button onClick={reset} className={ghost}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
