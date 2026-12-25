import { connection } from "next/server";
import { loadUniverse } from "@/lib/data/load";

export async function GET(request: Request) {
  await connection();
  try {
    const refresh = new URL(request.url).searchParams.get("refresh") === "1";
    const payload = await loadUniverse({ refresh });
    return Response.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Universe load failed";
    return Response.json({ error: message }, { status: 500 });
  }
}
