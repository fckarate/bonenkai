import { todasReservas } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Consulta pública: devolve apenas quais troféus já estão em alguma reserva.
// Nada de CPF, responsável, contato, valores ou comprovante.
export async function GET() {
  try {
    const trofeus = {};
    for (const r of await todasReservas()) {
      if (r.status === "cancelada") continue;
      for (const p of r.premiados || []) {
        if (trofeus[p.id] !== "confirmada") trofeus[p.id] = r.status === "confirmada" ? "confirmada" : "enviada";
      }
    }
    return Response.json({ trofeus, atualizado_em: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ erro: "Não foi possível consultar agora. Tente de novo em instantes." }, { status: 500 });
  }
}
