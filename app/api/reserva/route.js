import { soDigitos, cpfValido } from "@/lib/cpf";
import { randomUUID } from "node:crypto";
import { chaveDe, lerReserva, salvarReserva, salvarComprovante, todasReservas, apagar } from "@/lib/store";
import { FAIXAS, MAX_POR_FAIXA, calcularTotal, prazoEncerrado, MSG_PRAZO, MSG_SEM_ALTERACAO } from "@/lib/evento";
import { CAMPEAO_POR_ID, chavePessoa, chaveClube, clubeDaAssociacao } from "@/lib/campeoes";
import { publica } from "@/lib/publica";
import { professorPorCpf, MSG_ACESSO } from "@/lib/professores";
import { lerEnvio, envioCompleto } from "@/lib/comprovante-upload";
import { TIPOS_COMPROVANTE } from "@/lib/comprovante-regras";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TIPOS = TIPOS_COMPROVANTE;
const MAX_BYTES = 3.5 * 1024 * 1024;
const erro = (msg, status = 400) => Response.json({ erro: msg }, { status });
const texto = (v, max = 200) => String(v ?? "").trim().slice(0, max);

export async function POST(req) {
  try {
    if (prazoEncerrado()) return erro(MSG_PRAZO, 403);
    const form = await req.formData();
    let d;
    try { d = JSON.parse(form.get("dados") || "{}"); } catch { return erro("Dados inválidos."); }
    const arquivo = form.get("comprovante");
    if (form.getAll("comprovante").length > 1 || (arquivo && d.comprovante_token))
      return erro("Anexe apenas um arquivo. Se houver vários comprovantes, reúna todos em um único PDF.");

    const cpf = soDigitos(d.cpf);
    if (!cpfValido(cpf)) return erro("CPF inválido.");
    const professor = await professorPorCpf(cpf);
    if (!professor) return erro(MSG_ACESSO, 403);

    // Em reserva enviada só mudam os atletas premiados. Quantidades, responsável e comprovante
    // ficam como estão; novo comprovante apenas quando a FCK recusar o pagamento.
    const pedida = texto(d.chave, 80);
    const atual = pedida ? await lerReserva(pedida) : null;
    if (pedida) {
      if (atual?.cpf !== cpf) return erro("Reserva não encontrada.", 404);
      if (atual.status === "cancelada") return erro("Esta reserva foi cancelada. Faça uma nova reserva ou fale com a FCK.", 409);
      const temNovo = Boolean(d.comprovante_token || arquivo);
      if (atual.status === "recusada" && !temNovo) return erro("Anexe o novo comprovante de pagamento.");
      if (atual.status !== "recusada" && temNovo) return erro(MSG_SEM_ALTERACAO, 409);
      for (const k of ["responsavel_nome", "responsavel_telefone", "responsavel_email", ...FAIXAS.map((f) => f.chave)]) d[k] = atual[k];
    }
    const nome = texto(professor.nome || d.responsavel_nome);
    const telefone = texto(d.responsavel_telefone, 40);
    const email = texto(d.responsavel_email, 120);
    const associacao = clubeDaAssociacao(professor.associacao);
    // Endereço para envio dos ingressos (obrigatório em reserva nova; na edição só valida se já existir).
    const enviouEndereco = ["cep", "rua", "numero", "bairro", "cidade", "uf"].some((k) => texto(d["endereco_" + k], 120));
    let endereco = atual?.endereco || null;
    if (!pedida || enviouEndereco) {
      endereco = {
        nome: texto(d.endereco_nome, 80),
        cep: soDigitos(texto(d.endereco_cep, 12)),
        rua: texto(d.endereco_rua, 120),
        numero: texto(d.endereco_numero, 20),
        complemento: texto(d.endereco_complemento, 60),
        bairro: texto(d.endereco_bairro, 80),
        cidade: texto(d.endereco_cidade, 80),
        uf: texto(d.endereco_uf, 2).toUpperCase(),
      };
      if (endereco.nome.length < 3) return erro("Informe o nome de quem recebe os ingressos.");
      if (endereco.cep.length !== 8) return erro("Informe o CEP do endereço de envio dos ingressos.");
      if (!endereco.rua || !endereco.numero || !endereco.bairro || !endereco.cidade || endereco.uf.length !== 2)
        return erro("Complete o endereço de envio dos ingressos (rua, número, bairro, cidade e UF).");
    }
    if (nome.length < 3) return erro("Informe o nome completo do responsável pela reserva.");
    if (soDigitos(telefone).length < 10) return erro("Informe um telefone/WhatsApp com DDD.");
    if (!pedida && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro("Informe um e-mail válido do responsável pela reserva.");
    if (!associacao) return erro("Informe a associação.");
    if (!d.aceite && Array.isArray(d.premiados) && d.premiados.length > 0) return erro("Marque a confirmação sobre a retirada dos troféus.");

    const qtd = {};
    for (const f of FAIXAS) {
      const n = Number(d[f.chave]);
      if (!Number.isInteger(n) || n < 0 || n > MAX_POR_FAIXA) return erro(`Quantidade inválida em "${f.rotulo}".`);
      qtd[f.chave] = n;
    }
    const pessoas = FAIXAS.reduce((s, f) => s + qtd[f.chave], 0);
    if (pessoas < 1) return erro("A reserva precisa ter pelo menos 1 pessoa.");

    const ids = Array.isArray(d.premiados) ? [...new Set(d.premiados.map(String))] : [];
    const premiados = [];
    for (const id of ids) {
      const c = CAMPEAO_POR_ID[id];
      if (!c) return erro("Um dos campeões selecionados não consta no ranking. Recarregue a página.");
      if (chaveClube(c.assoc) !== chaveClube(associacao))
        return erro("Selecione apenas atletas do clube vinculado ao seu cadastro na FCK.", 403);
      premiados.push(c);
    }
    const chave = pedida || `${cpf}-${randomUUID().slice(0, 8)}`;
    const demais = (await todasReservas()).filter((r) => chaveDe(r) !== chave);
    const outras = demais.filter((r) => r.status !== "cancelada");
    const minhas = [...demais, ...(atual ? [atual] : [])]
      .filter((r) => r.cpf === cpf)
      .sort((a, b) => (a.criado_em < b.criado_em ? -1 : 1));
    // Cada categoria vencida é um troféu: só não pode repetir o mesmo troféu.
    for (const p of premiados) {
      const dono = outras.find((r) => (r.premiados || []).some((x) => x.id === p.id));
      if (!dono) continue;
      if (dono.cpf === cpf)
        return erro(`${p.name} (${p.mod}, cód. ${p.code}) já está na sua Reserva ${minhas.indexOf(dono) + 1} (${dono.protocolo}). O mesmo troféu não pode ser incluído de novo.`, 409);
      return erro(`${p.name} (cód. ${p.code}) já foi incluído em outra reserva (${dono.associacao}). Fale com a FCK se houver engano.`, 409);
    }

    // Quem já tem lugar em uma reserva anterior do professor não ocupa outro nesta.
    const comLugar = new Set(outras
      .filter((r) => r.cpf === cpf && (!atual || r.criado_em < atual.criado_em))
      .flatMap((r) => (r.premiados || []).map(chavePessoa)));
    const pessoasPremiadas = new Set(premiados.map(chavePessoa).filter((k) => k && !comLugar.has(k))).size;
    if (pessoasPremiadas > pessoas)
      return erro(pedida
        ? `Há mais atletas premiados (${pessoasPremiadas}) do que pessoas nesta reserva (${pessoas}). Para incluir mais pessoas, faça uma nova reserva.`
        : `Há ${pessoasPremiadas} atletas premiados, mas só ${pessoas} pessoa(s) na reserva. Aumente a quantidade de pessoas.`);

    let comprovante = atual?.comprovante || null;
    const temArquivo = arquivo && typeof arquivo === "object" && arquivo.size > 0;
    if (d.comprovante_token) {
      const envio = lerEnvio(d.comprovante_token, cpf);
      if (!envio || !(await envioCompleto(envio)))
        return erro("O envio do comprovante está incompleto ou expirou. Selecione o arquivo e envie novamente.");
      if (demais.some((r) => r.comprovante?.id === envio.id))
        return erro("Este comprovante já pertence a outra reserva sua. Confira em \"Minhas reservas\" antes de enviar de novo.", 409);
      comprovante = { id: envio.id, nome: envio.nome, tipo: envio.tipo, enviado_em: new Date().toISOString() };
    } else if (temArquivo) {
      const ext = TIPOS[arquivo.type];
      if (!ext) return erro("O comprovante deve ser imagem (JPG, PNG, HEIC) ou PDF.");
      if (arquivo.size > MAX_BYTES) return erro("Atualize a página para enviar um comprovante de até 20 MB.");
      const id = await salvarComprovante(cpf, arquivo);
      comprovante = { id, nome: texto(arquivo.name, 120) || `comprovante.${ext}`, tipo: arquivo.type, enviado_em: new Date().toISOString() };
    }
    if (!comprovante) return erro("Anexe o comprovante de pagamento.");

    // Selfie do professor: obrigatória na primeira vez da reserva; depois fica guardada.
    let selfie = atual?.selfie || null;
    const foto = form.get("selfie");
    if (!pedida) {
      if (!foto || typeof foto !== "object" || !(foto.size > 0)) return erro("Tire a selfie para confirmar que é você, o professor, enviando a reserva.");
      if (!["image/jpeg", "image/png", "image/webp"].includes(foto.type)) return erro("A selfie deve ser uma foto JPG ou PNG.");
      if (foto.size > 2.5 * 1024 * 1024) return erro("A selfie ficou grande demais. Tire a foto de novo.");
      selfie = { id: await salvarComprovante(cpf, foto), enviado_em: new Date().toISOString() };
    }

    const agora = new Date().toISOString();
    const reserva = {
      cpf,
      chave,
      protocolo: atual?.protocolo || `BNK-${cpf.slice(-4)}${Date.now().toString(36).slice(-4).toUpperCase()}`,
      criado_em: atual?.criado_em || agora,
      atualizado_em: agora,
      responsavel_nome: nome,
      responsavel_telefone: telefone,
      responsavel_email: email,
      ...(endereco ? { endereco } : {}),
      associacao,
      ...qtd,
      pessoas,
      valor_total: calcularTotal(qtd),
      premiados,
      pessoas_premiadas: pessoasPremiadas,
      acompanhantes: pessoas - pessoasPremiadas,
      comprovante,
      ...(selfie ? { selfie } : {}),
      status: atual && atual.status !== "recusada" ? atual.status : "pendente",
      ...(atual?.status_em ? { status_em: atual.status_em } : {}),
      obs_fck: atual?.obs_fck || "",
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "",
      user_agent: texto(req.headers.get("user-agent"), 300),
    };
    await salvarReserva(reserva);
    if (atual?.comprovante?.id && atual.comprovante.id !== comprovante.id) await apagar(atual.comprovante.id);
    return Response.json({ ok: true, reserva: publica(reserva) });
  } catch (e) {
    return erro("Não foi possível salvar agora. Tente de novo em instantes.", 500);
  }
}
