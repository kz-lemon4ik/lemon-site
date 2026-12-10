import { SNIFFED, isReplayStart, readHead } from "@/lib/osr";

export const TERMS_VERSION = "2026-12-01";

export interface Picked {
  file: File;
  mini: Uint8Array;
}

export interface Reading {
  replays: number;
  picked: Picked[];
  others: number;
  unreadable: number;
}

export interface ScanState {
  names: string[];
  terms: string;
  agreed: boolean;
  wait: number;
  limit: "daily_limit" | "daily_busy" | "budget" | "library" | null;
  retry_after: number | null;
  max_bytes: number;
  scan: BrowserScan | null;
}

export interface WaitingReplay {
  row: number;
  file: string;
}

export interface BrowserScan {
  id: string;
  state: "queued" | "running" | "done" | "failed";
  stage: string | null;
  done: number | null;
  total: number | null;
  place: number | null;
  error: string | null;
  warning: string | null;
  submission_id: string | null;
  replays: WaitingReplay[];
  sent: number[];
  created_at: number;
}

export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

export function inReplayFolder(file: File): boolean {
  if (!file.name.toLowerCase().endsWith(".osr")) {
    return false;
  }
  const parts = (file.webkitRelativePath || file.name).split("/");
  if (parts.length <= 2) {
    return true;
  }
  const [folder, parent] = [parts.at(-2)?.toLowerCase(), parts.at(-3)?.toLowerCase()];
  return folder === "r" && parent === "data";
}

const LAZER_HASH = /^[0-9a-f]{64}$/;

export function lazerHash(file: File): string | null {
  const parts = (file.webkitRelativePath || file.name).split("/");
  const [store, first, pair, hash] = parts.slice(-4);
  if (parts.length < 4 || store?.toLowerCase() !== "files" || !hash || !LAZER_HASH.test(hash)) {
    return null;
  }
  return first === hash[0] && pair === hash.slice(0, 2) ? hash : null;
}

export function uploadName(file: File): string {
  const hash = lazerHash(file);
  return hash ? `${hash}.osr` : file.name;
}

async function isReplay(file: File): Promise<boolean> {
  return isReplayStart(new Uint8Array(await file.slice(0, SNIFFED).arrayBuffer()));
}

const AT_ONCE = 8;

const PROGRESS_MS = 120;

export function joinedReadings(first: Reading, second: Reading): Reading {
  const names = new Set(first.picked.map((item) => uploadName(item.file)));
  return {
    replays: first.replays + second.replays,
    picked: [...first.picked, ...second.picked.filter((item) => !names.has(uploadName(item.file)))],
    others: first.others + second.others,
    unreadable: first.unreadable + second.unreadable,
  };
}

export async function readReplays(files: File[], names: string[], progress: (done: number, total: number) => void): Promise<Reading> {
  const wanted = new Set(names.map(nameKey));
  const seen = new Set<string>();
  const candidates = files.filter((file) => {
    const name = uploadName(file);
    return (inReplayFolder(file) || lazerHash(file) !== null) && !seen.has(name) && Boolean(seen.add(name));
  });
  const reading: Reading = { replays: 0, picked: [], others: 0, unreadable: 0 };
  let shown = 0;
  progress(0, candidates.length);
  for (let start = 0; start < candidates.length; start += AT_ONCE) {
    if (performance.now() - shown > PROGRESS_MS) {
      shown = performance.now();
      progress(start, candidates.length);
    }
    const batch = candidates.slice(start, start + AT_ONCE);
    const heads = await Promise.all(
      batch.map(async (file) => {
        if (lazerHash(file) !== null && !(await isReplay(file).catch(() => false))) {
          return "skipped" as const;
        }
        return readHead(file).catch(() => null);
      }),
    );
    heads.forEach((head, index) => {
      if (head === "skipped") {
        return;
      }
      reading.replays += 1;
      if (!head) {
        reading.unreadable += 1;
      } else if (head.mode === 0 && wanted.has(nameKey(head.player))) {
        reading.picked.push({ file: batch[index], mini: head.mini });
      } else {
        reading.others += 1;
      }
    });
  }
  progress(candidates.length, candidates.length);
  return reading;
}

export function bundleOf(picked: Picked[]): Blob {
  const encoder = new TextEncoder();
  const parts: BlobPart[] = [];
  for (const { file, mini } of picked) {
    const name = encoder.encode(uploadName(file));
    const head = new Uint8Array(2 + name.length + 4);
    const view = new DataView(head.buffer);
    view.setUint16(0, name.length, true);
    head.set(name, 2);
    view.setUint32(2 + name.length, mini.length, true);
    parts.push(head, mini as Uint8Array<ArrayBuffer>);
  }
  return new Blob(parts);
}

export async function gzipped(blob: Blob): Promise<Blob> {
  return new Response(blob.stream().pipeThrough(new CompressionStream("gzip"))).blob();
}

export function upload(blob: Blob, progress: (sent: number, total: number) => void): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `/api/user/browser-scans?terms=${TERMS_VERSION}`);
    request.setRequestHeader("content-type", "application/gzip");
    request.upload.onprogress = (event) => progress(event.loaded, event.total || blob.size);
    request.onload = () => {
      let body: unknown = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        body = null;
      }
      resolve({ status: request.status, body });
    };
    request.onerror = () => reject(new Error("network"));
    request.send(blob);
  });
}

export async function scanState(signal?: AbortSignal): Promise<ScanState | null> {
  const response = await fetch("/api/user/browser-scans", { signal, headers: { accept: "application/json" } });
  if (response.status === 401) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`The server answered ${response.status}`);
  }
  return response.json();
}

export async function scanOf(id: string, signal?: AbortSignal): Promise<BrowserScan> {
  const response = await fetch(`/api/user/browser-scans/${encodeURIComponent(id)}`, { signal, headers: { accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`The server answered ${response.status}`);
  }
  return response.json();
}

export async function sendReplay(submission: string, row: number, file: File): Promise<{ ok: boolean; error: string | null; retryAfter: number | null }> {
  const response = await fetch(`/api/user/submissions/${encodeURIComponent(submission)}/replays/${row}`, { method: "PUT", body: file });
  if (response.ok) {
    return { ok: true, error: null, retryAfter: null };
  }
  const body = (await response.json().catch(() => null)) as { error?: string; retry_after?: number } | null;
  return { ok: false, error: body?.error ?? `status_${response.status}`, retryAfter: body?.retry_after ?? null };
}

interface EntryLike {
  name: string;
  isFile: boolean;
  isDirectory: boolean;
}

interface FileEntryLike extends EntryLike {
  file: (done: (file: File) => void, failed: (error: unknown) => void) => void;
}

interface FolderEntryLike extends EntryLike {
  createReader: () => { readEntries: (done: (entries: EntryLike[]) => void, failed: (error: unknown) => void) => void };
}

const WALKED = new Set(["data", "r", "files"]);

function walked(path: string, name: string): boolean {
  const lower = name.toLowerCase();
  if (WALKED.has(lower)) {
    return true;
  }
  const parts = path.toLowerCase().split("/").filter(Boolean);
  const [store, first] = parts.slice(-2);
  if (parts.at(-1) === "files") {
    return /^[0-9a-f]$/.test(lower);
  }
  return store === "files" && /^[0-9a-f]$/.test(first ?? "") && lower.length === 2 && lower.startsWith(first) && /^[0-9a-f]{2}$/.test(lower);
}

async function children(folder: FolderEntryLike): Promise<EntryLike[]> {
  const reader = folder.createReader();
  const all: EntryLike[] = [];
  for (;;) {
    const batch = await new Promise<EntryLike[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) {
      return all;
    }
    all.push(...batch);
  }
}

export async function filesOfEntries(entries: EntryLike[]): Promise<File[]> {
  const found: File[] = [];
  const walk = async (entry: EntryLike, path: string, root: boolean): Promise<void> => {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileEntryLike).file(resolve, reject));
      Object.defineProperty(file, "webkitRelativePath", { value: `${path}${file.name}` });
      found.push(file);
    } else if (entry.isDirectory && (root || walked(path, entry.name))) {
      for (const child of await children(entry as FolderEntryLike)) {
        await walk(child, `${path}${entry.name}/`, false);
      }
    }
  };
  for (const entry of entries) {
    await walk(entry, "", true);
  }
  return found;
}

export function droppedEntries(items: DataTransferItemList): EntryLike[] {
  return [...items].map((item) => item.webkitGetAsEntry()).filter((entry): entry is FileSystemEntry => entry !== null);
}
