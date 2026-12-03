import { adminOk } from "@/lib/admin";
import { lerReserva, salvarReserva } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const STATUS = ["pendente", "confirmada", "recusada", "cancelada"];

export async function POST(req) {
  if (!adminOk(req)) return Response.json({ erro: "Senha incorreta." }, { status: 401 });
  const { chave, status, obs, rastreio } = await req.json();
  if (!STATUS.includes(status)) return Response.json({ erro: "Status inválido." }, { status: 400 });
  const r = await lerReserva(String(chave || ""));
  if (!r) return Response.json({ erro: "Reserva não encontrada." }, { status: 404 });
  if (rastreio !== undefined) {
    const cod = String(rastreio || "").replace(/\s+/g, "").toUpperCase();
    if (!cod) delete r.envio;
    else {
      if (!/^[A-Z0-9]{8,20}$/.test(cod)) return Response.json({ erro: "Código de rastreio inválido. Use só letras e números (ex.: AA123456789BR)." }, { status: 400 });
      r.envio = { rastreio: cod, postado_em: r.envio?.rastreio === cod ? r.envio.postado_em : new Date().toISOString() };
    }
  }
  r.status = status;
  if (typeof obs === "string") r.obs_fck = obs.trim().slice(0, 500);
  r.status_em = new Date().toISOString();
  await salvarReserva(r);
  return Response.json({ ok: true });
}
