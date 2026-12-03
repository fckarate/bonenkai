import { d1 } from "./d1";

export const MSG_ACESSO = "Acesso exclusivo ao professor principal do clube vinculado à FCK, previamente cadastrado pela Federação. CPF não cadastrado? Entre em contato com a FCK pelo e-mail fckarateoficial@gmail.com.";

export async function professorPorCpf(cpf) {
  const [professor] = await d1(
    "SELECT nome, associacao FROM professores WHERE cpf = ? LIMIT 1",
    [cpf]
  );
  return professor || null;
}
