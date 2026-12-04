import { soDigitos, cpfValido } from "@/lib/cpf";
import { todasReservas } from "@/lib/store";
import { publica } from "@/lib/publica";
import { prazoFinal, prazoEncerrado } from "@/lib/evento";
import { professorPorCpf, MSG_ACESSO } from "@/lib/professores";
import { chaveClube } from "@/lib/campeoes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const { cpf: bruto } = await req.json();
    const cpf = soDigitos(bruto);
    if (!cpfValido(cpf)) return Response.json({ erro: "CPF inválido. Confira os números." }, { status: 400 });
    const professor = await professorPorCpf(cpf);
    if (!professor) return Response.json({ erro: MSG_ACESSO }, { status: 403 });
    const todas = await todasReservas();
    const minhas = todas.filter((r) => r.cpf === cpf).sort((a, b) => (a.criado_em < b.criado_em ? -1 : 1));
    const tomados = todas
      .filter((r) => r.cpf !== cpf && r.status !== "cancelada")
      // O nome de quem reservou só aparece para professores do mesmo clube.
      .flatMap((r) => {
        const por = chaveClube(r.associacao) === chaveClube(professor.associacao) ? r.responsavel_nome : "";
        return (r.premiados || []).map(({ id, name, mod }) => ({ id, name, mod, por }));
      });
    return Response.json({
      professor,
      prazo: prazoFinal().toISOString(),
      encerrado: prazoEncerrado(),
      reservas: minhas.map(publica),
      tomados,
    });
  } catch (e) {
    return Response.json({ erro: "Não foi possível consultar agora. Tente de novo em instantes." }, { status: 500 });
  }
}
