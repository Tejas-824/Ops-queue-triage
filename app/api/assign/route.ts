import { runAndSaveAssignment } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  const summary = runAndSaveAssignment();
  return Response.json(summary);
}