import { adminOk } from "@/lib/admin";
import { lerReserva, salvarReserva } from "@/lib/store";
import { soDigitos } from "@/lib/cpf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const STATUS = ["pendente", "confirmada", "recusada", "cancelada"];

export async function POST(req) {
  if (!adminOk(req)) return Response.json({ erro: "Senha incorreta." }, { status: 401 });
  const { cpf, status, obs } = await req.json();
  if (!STATUS.includes(status)) return Response.json({ erro: "Status inválido." }, { status: 400 });
  const r = await lerReserva(soDigitos(cpf));
  if (!r) return Response.json({ erro: "Reserva não encontrada." }, { status: 404 });
  r.status = status;
  if (typeof obs === "string") r.obs_fck = obs.trim().slice(0, 500);
  r.status_em = new Date().toISOString();
  await salvarReserva(r);
  return Response.json({ ok: true });
}
