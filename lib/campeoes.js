// Campeões (1º lugar) dos Rankings Estaduais 2026 — Divisão A, Divisão B e Escolar.
// Formato compacto: r = [divisão+modalidade, código, categoria, nome, índice da associação, índice da escola?]
import bruto from "./campeoes-dados.json";

const MODS = ["Kata Individual", "Kumitê Individual", "Kata Equipe"];

// Unifica variações do mesmo clube ("YOKOHAMA DE KARATE" / "YOKOHAMA DE KARATÊ" -> "YOKOHAMA").
const semAcento = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim().replace(/[–—]/g, "-").replace(/\s+/g, " ");
const ALIAS = {
  "BOAVA SHOTOKAN": "BOAVA",
  "HACHIMAN CENTRO DE TREINAMENTO E SAUDE": "HACHIMAN",
  "ACADEMIA BUDO-KAI": "BUDO-KAI",
  "ALTO VALE DE KARATE-DO": "ALTO VALE",
  "ASSOCIACAO FRANCISQUENSE": "FRANCISQUENSE",
  "ESCOLA CIVICO-MILITAR NUCLEO EDUCACIONAL JOAO FERNANDO SOBRAL": "CIVICO MILITAR",
  "FME BC - CADU SOARES": "FME BALNEARIO CAMBORIU",
  "INSTITUTO ITOUPAVA CENTRAL": "ITOUPAVA CENTRAL",
  "KAMIKAZE TORQUATO": "KAMIKAZE",
  "KARATE DO ANTONIO CARLOS": "ANTONIO CARLOS",
  "ANTONIO CARLOS - AKAC": "ANTONIO CARLOS",
  "NAHA KARATE CLUBE": "NAHA",
  "TIMBO - ASSET": "TIMBO ASSET",
};
function limparClube(nome) {
  let t = nome
    .replace(/\s+KARAT[ÊE]\s+DE\s+I[ÇC]ARA/i, "")
    .replace(/\s+DE\s+KARAT[ÊE](?!-D)/i, "")
    .replace(/^KARAT[ÊE]\s+(?=TEAM)/i, "")
    .replace(/\s+KARAT[ÊE](?![-\w]|\s+CLUBE)/i, "")
    .trim();
  const k = semAcento(t);
  return ALIAS[k] ? ALIAS[k] : t;
}
export const chaveClube = (nome) => semAcento(limparClube(nome || ""));
const NOME_CLUBE = {};
for (const nome of bruto.a) {
  const limpo = limparClube(nome);
  const k = semAcento(limpo);
  // prefere a grafia com acento
  if (!NOME_CLUBE[k] || (/[^\x00-\x7f]/.test(limpo) && !/[^\x00-\x7f]/.test(NOME_CLUBE[k]))) NOME_CLUBE[k] = limpo;
}
const clubeCanonico = (nome) => NOME_CLUBE[chaveClube(nome)] || nome;

export const CAMPEOES = bruto.r.map(([dm, code, cat, name, a, s], i) => {
  const div = dm[0];
  const c = { id: `${div}${String(i).padStart(3, "0")}`, div, mod: MODS[Number(dm[1])], code, cat, name, assoc: clubeCanonico(bruto.a[a]) };
  if (s !== undefined) c.school = bruto.s[s];
  return c;
});
export const CAMPEAO_POR_ID = Object.fromEntries(CAMPEOES.map((c) => [c.id, c]));
export const ASSOCIACOES = [...new Set(CAMPEOES.map((c) => c.assoc))].sort((a, b) => a.localeCompare(b, "pt-BR"));
export const clubeDaAssociacao = (nome) => ASSOCIACOES.find((a) => chaveClube(a) === chaveClube(nome)) || String(nome || "").trim();
// Pessoas distintas que vão receber troféu individual (equipes não contam como pessoa).
export const chavePessoa = (c) =>
  c.mod === "Kata Equipe" ? null : c.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();

// Cada Kata Equipe vale 4 troféus; os títulos individuais, 1.
export const trofeusDe = (c) => (c?.mod === "Kata Equipe" ? 4 : 1);
export const contarTrofeus = (lista) => (lista || []).reduce((n, c) => n + trofeusDe(c), 0);
