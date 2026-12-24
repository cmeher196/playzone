import { getAvatar } from "@/lib/avatars";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const bytes = await getAvatar((await params).id);
  if (!bytes) return new Response("Not found", { status: 404 });
  // The URL carries ?v=<photoVersion>, so a replaced photo is fetched fresh.
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
