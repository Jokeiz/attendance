import { isOwner } from "@/lib/auth";
import { getPhoto } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await isOwner())) return new Response("Not allowed", { status: 401 });
  const { id } = await ctx.params;
  const photo = await getPhoto(Number(id));
  if (!photo) return new Response("Not found", { status: 404 });
  const m = photo.match(/^data:(image\/[a-z]+);base64,(.*)$/);
  if (!m) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(m[2], "base64"), {
    headers: { "Content-Type": m[1], "Cache-Control": "private, max-age=86400" },
  });
}
