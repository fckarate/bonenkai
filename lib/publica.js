// Versão da reserva que pode voltar ao navegador (sem caminho do arquivo nem IP).
export function publica(r) {
  if (!r) return null;
  const { comprovante, selfie, ip, user_agent, ...resto } = r;
  return { ...resto, chave: r.chave || r.cpf, tem_comprovante: Boolean(comprovante), tem_selfie: Boolean(selfie), comprovante_nome: comprovante?.nome || "" };
}
