import { loadUniverse as loadScan } from "./scan";
import type { UniversePayload } from "@/lib/screen/types";

export async function loadUniverse(options?: { refresh?: boolean }): Promise<UniversePayload> {
  return loadScan(options);
}
