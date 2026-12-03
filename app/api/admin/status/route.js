import { adminOk } from "@/lib/admin";
import { lerReserva, salvarReserva } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const STATUS = ["pendente", "confirmada", "recusada", "cancelada"];

export async function POST(req) {
  if (!adminOk(req)) return Response.json({ erro: "Senha incorreta." }, { status: 401 });
  const { chave, status, obs, rastreio, entrega } = await req.json();
  if (!STATUS.includes(status)) return Response.json({ erro: "Status inválido." }, { status: 400 });
  const r = await lerReserva(String(chave || ""));
  if (!r) return Response.json({ erro: "Reserva não encontrada." }, { status: 404 });
  if (entrega !== undefined || rastreio !== undefined) {
    const tipo = entrega !== undefined ? String(entrega || "") : (rastreio ? "correio" : r.envio?.tipo || "");
    if (!["", "correio", "maos"].includes(tipo)) return Response.json({ erro: "Forma de entrega inválida." }, { status: 400 });
    if (!tipo) delete r.envio;
    else if (tipo === "maos") r.envio = { tipo: "maos", definido_em: new Date().toISOString() };
    else {
      const cod = String(rastreio ?? r.envio?.rastreio ?? "").replace(/\s+/g, "").toUpperCase();
      if (cod && !/^[A-Z0-9]{8,20}$/.test(cod)) return Response.json({ erro: "Código de rastreio inválido. Use só letras e números (ex.: AA123456789BR)." }, { status: 400 });
      const igual = r.envio?.rastreio === cod;
      r.envio = { tipo: "correio", ...(cod ? { rastreio: cod, postado_em: igual && r.envio?.postado_em ? r.envio.postado_em : new Date().toISOString() } : {}) };
    }
  }
  r.status = status;
  if (typeof obs === "string") r.obs_fck = obs.trim().slice(0, 500);
  r.status_em = new Date().toISOString();
  await salvarReserva(r);
  return Response.json({ ok: true });
}
