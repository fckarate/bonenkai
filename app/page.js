import Formulario from "./Formulario";
import { prazoEncerrado } from "@/lib/evento";

// A página é montada a cada acesso para saber se o prazo (18h de 10/12/2026) já passou.
export const dynamic = "force-dynamic";

export default function Page() {
  return <Formulario encerradoInicial={prazoEncerrado()} />;
}
