import { NextResponse } from "next/server";
import { listSessions } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const sessions = listSessions();
  return NextResponse.json({ sessions });
}
