import { todasReservas } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Consulta pública: devolve apenas os troféus que já estão em alguma reserva.
// Nada de quantidade de pessoas, CPF, responsável, contato, valores ou comprovante.
export async function GET() {
  try {
    const trofeus = new Set();
    for (const r of await todasReservas()) {
      if (r.status === "cancelada" || r.status === "recusada") continue;
      for (const p of r.premiados || []) trofeus.add(p.id);
    }
    return Response.json({ reservados: [...trofeus], atualizado_em: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ erro: "Não foi possível consultar agora. Tente de novo em instantes." }, { status: 500 });
  }
}
