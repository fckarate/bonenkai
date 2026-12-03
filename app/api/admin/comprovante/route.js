import { adminOk } from "@/lib/admin";
import { lerReserva, abrirComprovante } from "@/lib/store";
import { soDigitos } from "@/lib/cpf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!adminOk(req)) return new Response("Senha incorreta.", { status: 401 });
  const cpf = soDigitos(new URL(req.url).searchParams.get("cpf"));
  const r = await lerReserva(cpf);
  if (!r?.comprovante) return new Response("Comprovante não encontrado.", { status: 404 });
  const f = await abrirComprovante(r.comprovante.id);
  if (!f) return new Response("Comprovante não encontrado.", { status: 404 });
  const nome = encodeURIComponent(r.comprovante.nome || "comprovante");
  let posicao = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (posicao >= f.bytes.length) return controller.close();
      controller.enqueue(f.bytes.subarray(posicao, posicao + 65536));
      posicao += 65536;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": r.comprovante.tipo || f.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${nome}`,
      "Cache-Control": "private, no-store",
    },
  });
}
