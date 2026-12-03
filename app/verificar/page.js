"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CAMPEOES, ASSOCIACOES } from "@/lib/campeoes";
import { DIVISOES } from "@/lib/evento";

const INTERVALO = 30000;

export default function Verificar() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [clube, setClube] = useState("");

  const atualizar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await fetch("/api/consulta", { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || "Falha ao consultar.");
      setDados(j);
      setErro("");
    } catch (e) {
      setErro(e.message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    atualizar();
    const t = setInterval(() => { if (!document.hidden) atualizar(); }, INTERVALO);
    return () => clearInterval(t);
  }, [atualizar]);

  const grupos = useMemo(() => {
    if (!clube || !dados) return [];
    const reservados = new Set(dados.reservados);
    const lista = CAMPEOES
      .filter((c) => c.assoc === clube && reservados.has(c.id))
      .sort((a, z) => a.name.localeCompare(z.name, "pt-BR") || a.mod.localeCompare(z.mod, "pt-BR"));
    return DIVISOES.map((d) => ({ ...d, itens: lista.filter((c) => c.div === d.chave) }));
  }, [clube, dados]);

  return (
    <section className="cartao verificacao">
      <h2>Verificar reserva</h2>
      <p className="subtitulo-etapa">
        Escolha o clube para ver quais campeões de ranking o professor já reservou.
      </p>
      <div className="campo">
        <label htmlFor="v-clube">Clube</label>
        <select id="v-clube" value={clube} onChange={(e) => setClube(e.target.value)}>
          <option value="">Escolha o clube</option>
          {ASSOCIACOES.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <div className="acoes" style={{ justifyContent: "space-between" }}>
        <span className="ajuda" role="status">
          {dados ? `Atualizado às ${new Date(dados.atualizado_em).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })} · atualiza sozinho a cada 30 segundos` : "Consultando…"}
        </span>
        <button type="button" className="link" onClick={atualizar} disabled={carregando}>Atualizar agora</button>
      </div>
      {erro && <div className="alerta erro" role="alert">{erro}</div>}

      {dados && clube && (
        <>
          {grupos.map((g) => (
            <div className="verificacao-grupo" key={g.chave}>
              <h3>Ranking {g.chave === "E" ? "Escolar" : g.chave}</h3>
              {g.itens.length === 0 && <p className="ajuda">Nenhum campeão reservado.</p>}
              {g.itens.map((c) => (
                <div className="reserva-item" key={c.id}>
                  <div>
                    <div className="verificacao-nome">{c.name}</div>
                    <div className="ajuda">{c.mod} · {c.cat}</div>
                  </div>
                  <div><span className="status confirmada">Reservado</span></div>
                </div>
              ))}
            </div>
          ))}
          <p className="ajuda" style={{ margin: 0 }}>Seu nome não aparece? Fale com o professor do seu clube. O prazo vai até 10/12/2026, às 18h.</p>
        </>
      )}
      <div><a className="botao sec verificacao-voltar" href="/">Voltar ao início</a></div>
    </section>
  );
}
