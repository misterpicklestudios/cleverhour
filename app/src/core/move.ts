import type { Meta, Play } from "./db";
import { importAll } from "./db";

/** SHA-256 of the first address of the web version. Only that page may hand over progress. */
const FROM = "ad910fe4e241bb71c968d48ad4ca0f0c5fae523addd07cd3fb8d8a2ea82e6ae1";

/**
 * The web version got a new address, and a browser keeps saved games per address.
 * The old page sends everything along once, behind the # so that it reaches no server.
 */
export async function moveIn(): Promise<void> {
  if (!location.hash.startsWith("#move=")) return;
  const packed = location.hash.slice(6);
  history.replaceState(null, "", location.pathname);
  try {
    const origin = new TextEncoder().encode(new URL(document.referrer).origin);
    const sum = [...new Uint8Array(await crypto.subtle.digest("SHA-256", origin))].map((b) => b.toString(16).padStart(2, "0")).join("");
    if (sum !== FROM) return;
    const bytes = Uint8Array.from(atob(packed.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    await importAll(JSON.parse(text) as { plays: Play[]; meta: Partial<Meta> });
  } catch (error) {
    console.error("Could not move the progress", error);
  }
}
