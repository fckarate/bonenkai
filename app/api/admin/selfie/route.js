import { adminOk } from "@/lib/admin";
import { lerReserva, abrirComprovante } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!adminOk(req)) return new Response("Senha incorreta.", { status: 401 });
  const r = await lerReserva(new URL(req.url).searchParams.get("chave") || "");
  if (!r?.selfie) return new Response("Selfie não encontrada.", { status: 404 });
  const f = await abrirComprovante(r.selfie.id);
  if (!f) return new Response("Selfie não encontrada.", { status: 404 });
  return new Response(f.bytes, {
    headers: { "Content-Type": f.mime || "image/jpeg", "Content-Disposition": "inline", "Cache-Control": "private, no-store" },
  });
}
