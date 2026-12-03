import { soDigitos, cpfValido } from "@/lib/cpf";
import { professorPorCpf, MSG_ACESSO } from "@/lib/professores";
import { prazoEncerrado, MSG_PRAZO } from "@/lib/evento";
import { lerReserva } from "@/lib/store";
import { d1 } from "@/lib/d1";
import { criarEnvio, lerEnvio } from "@/lib/comprovante-upload";
import { COMPROVANTE_PARTE_BYTES, MAX_COMPROVANTE_BYTES, TIPOS_COMPROVANTE } from "@/lib/comprovante-regras";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const erro = (msg, status = 400) => Response.json({ erro: msg }, { status });

export async function POST(req) {
  try {
    if (prazoEncerrado()) return erro(MSG_PRAZO, 403);
    const inicio = req.headers.get("content-type")?.includes("application/json");
    const entrada = inicio ? await req.json() : await req.formData();
    const cpf = soDigitos(inicio ? entrada.cpf : entrada.get("cpf"));
    if (!cpfValido(cpf)) return erro("CPF inválido.");
    if (!(await professorPorCpf(cpf))) return erro(MSG_ACESSO, 403);
    const chave = String((inicio ? entrada.chave : entrada.get("chave")) || "").slice(0, 80);
    const reserva = chave ? await lerReserva(chave) : null;
    if (reserva && reserva.cpf !== cpf) return erro("Reserva não encontrada.", 404);
    if (reserva?.status === "confirmada") return erro("A reserva já foi confirmada. Para alterar, entre em contato com a FCK.", 409);

    if (inicio) {
      if (!TIPOS_COMPROVANTE[entrada.tipo]) return erro("Envie uma imagem ou um arquivo PDF.");
      if (!Number.isInteger(entrada.tamanho) || entrada.tamanho < 1 || entrada.tamanho > MAX_COMPROVANTE_BYTES)
        return erro("O arquivo deve ter até 20 MB.");
      return Response.json({ token: criarEnvio(cpf, entrada), parte_bytes: COMPROVANTE_PARTE_BYTES });
    }

    const dados = lerEnvio(entrada.get("token"), cpf);
    if (!dados) return erro("Envio expirado ou inválido. Selecione o arquivo e tente novamente.");
    const parte = Number(entrada.get("parte"));
    const arquivo = entrada.get("arquivo");
    const total = Math.ceil(dados.tamanho / COMPROVANTE_PARTE_BYTES);
    if (!Number.isInteger(parte) || parte < 0 || parte >= total || !arquivo || typeof arquivo.arrayBuffer !== "function")
      return erro("Parte do arquivo inválida.");
    const esperado = Math.min(COMPROVANTE_PARTE_BYTES, dados.tamanho - parte * COMPROVANTE_PARTE_BYTES);
    if (arquivo.size !== esperado) return erro("Parte do arquivo incompleta. Tente novamente.");
    const [usado] = await d1("SELECT 1 AS usado FROM bonenkai_reservas WHERE json_extract(dados, '$.comprovante.id') = ? LIMIT 1", [dados.id]);
    if (usado) return erro("Este comprovante já foi anexado à reserva. Para substituir, selecione um novo arquivo.", 409);
    const b64 = Buffer.from(await arquivo.arrayBuffer()).toString("base64");
    await d1(
      "INSERT INTO bonenkai_arquivos (id, parte, mime, dados) VALUES (?, ?, ?, ?) ON CONFLICT(id, parte) DO UPDATE SET dados = excluded.dados",
      [dados.id, parte, dados.tipo, b64]
    );
    return Response.json({ ok: true });
  } catch {
    return erro("Não foi possível enviar o comprovante. Tente novamente em instantes.", 500);
  }
}
