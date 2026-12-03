import { soDigitos, cpfValido } from "@/lib/cpf";
import { lerReserva, todasReservas } from "@/lib/store";
import { publica } from "@/lib/publica";
import { prazoFinal, prazoEncerrado } from "@/lib/evento";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { cpf: bruto } = await req.json();
    const cpf = soDigitos(bruto);
    if (!cpfValido(cpf)) return Response.json({ erro: "CPF inválido. Confira os números." }, { status: 400 });
    const todas = await todasReservas();
    const minha = todas.find((r) => r.cpf === cpf) || (await lerReserva(cpf));
    const tomados = todas
      .filter((r) => r.cpf !== cpf && r.status !== "cancelada")
      .flatMap((r) => (r.premiados || []).map((p) => p.id));
    return Response.json({
      prazo: prazoFinal().toISOString(),
      encerrado: prazoEncerrado(),
      reserva: publica(minha),
      tomados,
    });
  } catch (e) {
    return Response.json({ erro: "Não foi possível consultar agora. Tente de novo em instantes." }, { status: 500 });
  }
}
