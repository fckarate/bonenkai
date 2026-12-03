// Reservas e comprovantes no Cloudflare D1 (tabelas bonenkai_*).
import { d1 } from "./d1";

const TAM_PARTE = 90000; // caracteres base64 por linha

// A coluna "cpf" guarda a chave da reserva. Reservas antigas usam o próprio CPF como chave;
// as novas usam "cpf-identificador", permitindo várias reservas por professor.
export const chaveDe = (r) => r.chave || r.cpf;

export async function lerReserva(chave) {
  const [r] = await d1("SELECT dados FROM bonenkai_reservas WHERE cpf = ?", [chave]);
  return r ? JSON.parse(r.dados) : null;
}

export async function salvarReserva(reserva) {
  await d1(
    `INSERT INTO bonenkai_reservas (cpf, protocolo, status, dados, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(cpf) DO UPDATE SET protocolo = excluded.protocolo, status = excluded.status,
       dados = excluded.dados, atualizado_em = excluded.atualizado_em`,
    [chaveDe(reserva), reserva.protocolo, reserva.status, JSON.stringify(reserva), reserva.criado_em, reserva.atualizado_em || new Date().toISOString()]
  );
  // Índice de campeões por reserva (um campeão só pode estar em uma reserva ativa).
  await d1("DELETE FROM bonenkai_premiados WHERE cpf = ?", [chaveDe(reserva)]);
  if (reserva.status !== "cancelada") {
    for (const p of reserva.premiados || []) {
      await d1("INSERT OR REPLACE INTO bonenkai_premiados (campeao_id, cpf) VALUES (?, ?)", [p.id, chaveDe(reserva)]);
    }
  }
}

export async function todasReservas() {
  const rows = await d1("SELECT dados FROM bonenkai_reservas ORDER BY criado_em DESC");
  return rows.map((r) => JSON.parse(r.dados));
}

export async function salvarComprovante(cpf, file) {
  const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const id = `${cpf}-${crypto.randomUUID()}`;
  const partes = [];
  for (let i = 0; i < b64.length; i += TAM_PARTE) partes.push(b64.slice(i, i + TAM_PARTE));
  for (let i = 0; i < partes.length; i += 6) {
    await Promise.all(
      partes.slice(i, i + 6).map((dados, j) =>
        d1("INSERT INTO bonenkai_arquivos (id, parte, mime, dados) VALUES (?, ?, ?, ?)", [id, i + j, file.type, dados])
      )
    );
  }
  return id;
}

export async function abrirComprovante(id) {
  const rows = await d1("SELECT parte, mime, dados FROM bonenkai_arquivos WHERE id = ? ORDER BY parte", [id]);
  if (!rows.length) return null;
  return { mime: rows[0].mime, bytes: Buffer.from(rows.map((r) => r.dados).join(""), "base64") };
}

export async function apagar(id) {
  try { await d1("DELETE FROM bonenkai_arquivos WHERE id = ?", [id]); } catch {}
}
