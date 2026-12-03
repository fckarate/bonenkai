"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CAMPEOES, ASSOCIACOES } from "@/lib/campeoes";
import { DIVISOES, MODALIDADES, rotuloDivisao } from "@/lib/evento";

const INTERVALO = 30000;
const normal = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
const SITUACAO = {
  confirmada: ["confirmada", "Reserva confirmada"],
  enviada: ["pendente", "Reserva feita · aguardando confirmação"],
  nao: ["recusada", "Sem reserva"],
};

export default function Verificar() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [clube, setClube] = useState("");
  const [div, setDiv] = useState("");
  const [mod, setMod] = useState("");
  const [busca, setBusca] = useState("");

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

  const pronto = Boolean(clube || normal(busca).length >= 3);
  const lista = useMemo(() => {
    if (!pronto) return [];
    const b = normal(busca);
    return CAMPEOES
      .filter((c) => !clube || c.assoc === clube)
      .filter((c) => !div || c.div === div)
      .filter((c) => !mod || c.mod === mod)
      .filter((c) => !b || normal(`${c.name} ${c.code}`).includes(b))
      .sort((a, z) => a.name.localeCompare(z.name, "pt-BR") || a.mod.localeCompare(z.mod, "pt-BR"));
  }, [pronto, clube, div, mod, busca]);
  const feitas = lista.filter((c) => dados?.trofeus[c.id]).length;

  return (
    <section className="cartao verificacao">
      <h2>Verificar reserva</h2>
      <p className="subtitulo-etapa">
        Consulte se o seu troféu já foi incluído em uma reserva pelo professor. Escolha o clube ou digite pelo menos 3 letras do nome.
      </p>
      <div className="grade">
        <div className="campo">
          <label htmlFor="v-clube">Clube</label>
          <select id="v-clube" value={clube} onChange={(e) => setClube(e.target.value)}>
            <option value="">Todos os clubes</option>
            {ASSOCIACOES.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="v-nome">Nome do atleta ou equipe</label>
          <input id="v-nome" type="text" autoComplete="off" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="v-div">Ranking</label>
          <select id="v-div" value={div} onChange={(e) => setDiv(e.target.value)}>
            <option value="">Todos</option>
            {DIVISOES.map((d) => <option key={d.chave} value={d.chave}>{d.rotulo}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="v-mod">Modalidade</label>
          <select id="v-mod" value={mod} onChange={(e) => setMod(e.target.value)}>
            <option value="">Todas</option>
            {MODALIDADES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </div>

      <div className="acoes" style={{ justifyContent: "space-between" }}>
        <span className="ajuda" role="status">
          {dados ? `Atualizado às ${new Date(dados.atualizado_em).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })} · atualiza sozinho a cada 30 segundos` : "Consultando…"}
        </span>
        <button type="button" className="link" onClick={atualizar} disabled={carregando}>Atualizar agora</button>
      </div>
      {erro && <div className="alerta erro" role="alert">{erro}</div>}

      {dados && pronto && (
        <>
          <div className="resumo-pessoas">
            <span className="pilula">{lista.length} troféu(s)</span>
            <span className="pilula ouro">{feitas} com reserva</span>
            <span className="pilula">{lista.length - feitas} sem reserva</span>
          </div>
          {lista.length === 0 && <p style={{ margin: 0 }}>Nenhum campeão encontrado com esse filtro.</p>}
          {lista.map((c) => {
            const [classe, texto] = SITUACAO[dados.trofeus[c.id] || "nao"];
            return (
              <div className="reserva-item" key={c.id}>
                <div>
                  <div className="verificacao-nome">{c.name}</div>
                  <div className="ajuda">{rotuloDivisao(c.div)} · {c.mod} · {c.cat}</div>
                  <div className="ajuda">{c.assoc}</div>
                </div>
                <div><span className={`status ${classe}`}>{texto}</span></div>
              </div>
            );
          })}
          <p className="ajuda" style={{ margin: 0 }}>Apareceu “Sem reserva”? Fale com o professor do seu clube. O prazo vai até 10/12/2026.</p>
        </>
      )}
      <div><a className="botao sec verificacao-voltar" href="/">Voltar ao início</a></div>
    </section>
  );
}
