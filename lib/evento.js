// Dados do evento e regras de preço — fonte única para o formulário e para a API.
export const EVENTO = {
  nome: "Bonenkai FCK 2026",
  subtitulo: "Entrega do Troféu Mérito Esportivo e Jantar Dançante",
  reservas: "Página de reservas para atletas premiados, familiares, acompanhantes e demais convidados.",
  local: "Restaurante Rudnick — Joinville/SC",
  data: "Sábado, 19/12/2026",
  recepcao: "Recepção a partir das 17h30",
  entrega: "Entrega dos troféus a partir das 18h10",
  endereco: "BR-101, Km 25, 24931 · Rio Bonito · Joinville/SC · CEP 89239-501",
};

export const FAIXAS = [
  { chave: "qtd_0_5", rotulo: "Crianças de 0 a 5 anos", preco: 0 },
  { chave: "qtd_6_10", rotulo: "Crianças de 6 a 10 anos", preco: 92 },
  { chave: "qtd_11", rotulo: "11 anos ou mais", preco: 180 },
];

export const MAX_POR_FAIXA = 100;

// Dados de pagamento. Enquanto for null, o formulário mostra "em breve".
// Formato: [{ rotulo: "Chave PIX (CNPJ)", valor: "..." }, ...]
export const PAGAMENTO = [
  { rotulo: "Favorecido", valor: "STANCI INNOVATE EVENTOS" },
  { rotulo: "Chave Pix (CNPJ)", valor: "52.801.424/0001-59" },
  { rotulo: "Banco", valor: "0260 – NU PAGAMENTOS S.A." },
  { rotulo: "Agência / Conta", valor: "0001 / 52118052-1" },
];

export const PRAZO_PADRAO = "2026-12-10T18:00:00-03:00";

export function prazoFinal() {
  const d = new Date(process.env.PRAZO_FINAL || PRAZO_PADRAO);
  return isNaN(d) ? new Date(PRAZO_PADRAO) : d;
}
export const prazoEncerrado = () => Date.now() > prazoFinal().getTime();
export const MSG_PRAZO = "O prazo para reservas e confirmações terminou em 10/12/2026, às 18h. Fale com a FCK.";

export const MSG_SEM_ALTERACAO = "As quantidades e o comprovante de uma reserva enviada não podem ser alterados. Em caso de erro, fale com a FCK.";

export function calcularTotal(q) {
  return FAIXAS.reduce((s, f) => s + (Number(q?.[f.chave]) || 0) * f.preco, 0);
}

export const brl = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const DIVISOES = [
  { chave: "A", rotulo: "Divisão A" },
  { chave: "B", rotulo: "Divisão B" },
  { chave: "E", rotulo: "Escolar" },
];
export const MODALIDADES = ["Kata Individual", "Kumitê Individual", "Kata Equipe"];
export const rotuloDivisao = (k) => DIVISOES.find((d) => d.chave === k)?.rotulo ?? k;
