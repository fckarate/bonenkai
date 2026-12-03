// Versão da reserva que pode voltar ao navegador (sem caminho do arquivo nem IP).
export function publica(r) {
  if (!r) return null;
  const { comprovante, ip, user_agent, ...resto } = r;
  return { ...resto, chave: r.chave || r.cpf, tem_comprovante: Boolean(comprovante), comprovante_nome: comprovante?.nome || "" };
}
