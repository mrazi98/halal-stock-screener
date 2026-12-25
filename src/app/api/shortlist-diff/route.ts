import { connection } from "next/server";
import { loadUniverse } from "@/lib/data/load";
import { shortlistDiffFor } from "@/lib/research/workflow";

export async function GET() {
  await connection();
  try {
    const payload = await loadUniverse();
    const diff = shortlistDiffFor(payload, { persist: true });
    return Response.json(diff);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Shortlist diff failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
