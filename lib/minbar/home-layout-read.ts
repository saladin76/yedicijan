import "server-only";

import { prisma } from "@/lib/prisma";
import { parseHomeLayout, type HomeLayoutConfig } from "./home-layout";

/**
 * The layout as the homepage reads it (server only): one `GlobalSettings`
 * read, kept in memory for a minute and dropped as soon as the dashboard saves
 * (`invalidateHomeLayoutCache`). A missing, broken, slow or unreachable row is
 * the default layout, so the homepage never waits on it for long and never
 * changes because of it.
 *
 * The cache lives on `globalThis` so the page and the API route share it even
 * when Next bundles them separately.
 */

const TTL_MS = 60_000;
/** The homepage's own upstream requests time out at 3 s; this read stays well inside that. */
const READ_TIMEOUT_MS = 1_500;

type Slot = { value: HomeLayoutConfig; at: number } | null;
type Store = { slot: Slot; pending: Promise<HomeLayoutConfig> | null; gen: number };
const KEY = "__yedicihanHomeLayoutCache";
const store: Store = ((globalThis as Record<string, unknown>)[KEY] as Store | undefined) ?? { slot: null, pending: null, gen: 0 };
(globalThis as Record<string, unknown>)[KEY] = store;

async function load(): Promise<HomeLayoutConfig> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const row = await Promise.race([
      prisma.globalSettings.findFirst({ orderBy: { createdAt: "asc" }, select: { homeLayout: true } }),
      new Promise<null>((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), READ_TIMEOUT_MS);
      }),
    ]);
    return parseHomeLayout(row?.homeLayout ?? null);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function readHomeLayout(): Promise<HomeLayoutConfig> {
  const now = Date.now();
  if (store.slot && now - store.slot.at < TTL_MS) return store.slot.value;
  if (!store.pending) {
    const gen = store.gen;
    store.pending = load()
      .then((value) => {
        /* A save during the read makes this value stale: serve it once, do not keep it. */
        if (gen === store.gen) store.slot = { value, at: Date.now() };
        return value;
      })
      .catch((e) => {
        console.error("readHomeLayout:", e instanceof Error ? e.message : e);
        /* Keep serving the last good layout; with none, the default. Not cached, so the next request retries. */
        return store.slot?.value ?? parseHomeLayout(null);
      })
      .finally(() => {
        if (gen === store.gen) store.pending = null;
      });
  }
  return store.pending ?? parseHomeLayout(null);
}

/** Called by `PUT /api/home-layout` so a save shows on the next homepage request. */
export function invalidateHomeLayoutCache() {
  store.slot = null;
  store.pending = null;
  store.gen += 1;
}
