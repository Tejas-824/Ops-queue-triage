import { createRequest, listRequests } from "@/lib/db";
import { validateNewRequest } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ requests: listRequests() });
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ errors: ["Body is not valid JSON"] }, { status: 400 });
  }

  const check = validateNewRequest(body);
  if (!check.ok) {
    return Response.json({ errors: check.errors }, { status: 400 });
  }

  const created = createRequest(check.value);
  return Response.json({ request: created }, { status: 201 });
}