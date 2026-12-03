import { adminOk } from "@/lib/admin";
import { todasReservas } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!adminOk(req)) return Response.json({ erro: "Senha incorreta." }, { status: 401 });
  const lista = await todasReservas();
  lista.sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1));
  return Response.json({ reservas: lista.map(({ ip, user_agent, ...r }) => ({ ...r, chave: r.chave || r.cpf })) });
}
