import { NextResponse } from "next/server";
import { ApproveRequestSchema } from "@/lib/schemas";
import { getSession, saveSession } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = getSession(id);
    if (!session) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const body = await req.json();
    const parsed = ApproveRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid approval payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    session.approvedNote = parsed.data.approvedNote.trim();
    session.approvedAt = nowIso;
    session.updatedAt = nowIso;
    session.status = "approved";

    saveSession(session);

    return NextResponse.json({ session });
  } catch (err) {
    console.error("POST /api/sessions/[id]/approve error:", err);
    return NextResponse.json(
      { error: "Failed to approve clinical note" },
      { status: 500 }
    );
  }
}
