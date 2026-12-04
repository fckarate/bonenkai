# Bonenkai 2026 — FCK

Formulário público de reservas do Bonenkai 2026 (jantar dançante e Troféu Mérito Esportivo) da Federação Catarinense de Karatê.

- Next.js 15 (App Router) na Vercel; banco Cloudflare D1 (REST).
- Variáveis de ambiente (Vercel): `CF_ACCOUNT_ID`, `CF_D1_DATABASE_ID`, `CF_API_TOKEN`, `ADMIN_PASSWORD`, `PRAZO_FINAL` (opcional).
- Tabelas D1: `bonenkai_reservas`, `bonenkai_premiados`, `bonenkai_arquivos`.
- Dados do evento e preços: `lib/evento.js`. Campeões: `lib/campeoes-dados.json` e `lib/campeoes.js`.
- Painel da FCK: `/admin`.
- Consulta pública de reservas dos campeões (sem CPF): `/verificar`.
- `npm install && npm run dev`
- Acesso por CPF: tabela `professores` (compartilhada com outro sistema) ou `bonenkai_acessos` (liberados só para as reservas; colunas cpf, nome, associacao). Nunca coloque CPFs no repositório.
