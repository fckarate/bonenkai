import { createHmac, timingSafeEqual, randomUUID } from "node:crypto";
import { COMPROVANTE_PARTE_BYTES, MAX_COMPROVANTE_BYTES, TIPOS_COMPROVANTE } from "./comprovante-regras";
import { d1 } from "./d1";

function assinar(payload) {
  const segredo = process.env.CF_API_TOKEN;
  if (!segredo) throw new Error("Envio de comprovantes não configurado.");
  return createHmac("sha256", segredo).update(`bonenkai-comprovante:${payload}`).digest();
}

export function criarEnvio(cpf, arquivo) {
  const dados = {
    id: `${cpf}-${randomUUID()}`, cpf,
    nome: String(arquivo.nome || "comprovante").trim().slice(0, 120),
    tipo: arquivo.tipo, tamanho: arquivo.tamanho,
    expira: Date.now() + 2 * 60 * 60 * 1000,
  };
  const payload = Buffer.from(JSON.stringify(dados)).toString("base64url");
  return `${payload}.${assinar(payload).toString("base64url")}`;
}

export function lerEnvio(token, cpf) {
  try {
    const [payload, assinatura, extra] = String(token || "").split(".");
    if (!payload || !assinatura || extra || payload.length > 3000) return null;
    const recebida = Buffer.from(assinatura, "base64url");
    const esperada = assinar(payload);
    if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) return null;
    const dados = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (dados.cpf !== cpf || dados.expira < Date.now() || !TIPOS_COMPROVANTE[dados.tipo]
      || !Number.isInteger(dados.tamanho) || dados.tamanho < 1 || dados.tamanho > MAX_COMPROVANTE_BYTES) return null;
    return dados;
  } catch { return null; }
}

export async function envioCompleto(dados) {
  const [r] = await d1(
    "SELECT COUNT(*) AS quantidade, MIN(parte) AS primeira, MAX(parte) AS ultima, SUM(length(dados)) AS tamanho FROM bonenkai_arquivos WHERE id = ? AND mime = ?",
    [dados.id, dados.tipo]
  );
  const partes = Math.ceil(dados.tamanho / COMPROVANTE_PARTE_BYTES);
  return r?.quantidade === partes && r.primeira === 0 && r.ultima === partes - 1
    && r.tamanho === Math.ceil(dados.tamanho / 3) * 4;
}
