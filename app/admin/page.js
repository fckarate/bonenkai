"use client";

import { useMemo, useState } from "react";
import { brl, rotuloDivisao } from "@/lib/evento";
import { formatarCpf } from "@/lib/cpf";
import { contarTrofeus, trofeusDe } from "@/lib/campeoes";

const STATUS = [
  ["pendente", "Em análise"],
  ["confirmada", "Confirmada"],
  ["recusada", "Recusada"],
  ["cancelada", "Cancelada"],
];
const rotStatus = Object.fromEntries(STATUS);

function csv(linhas) {
  return "﻿" + linhas.map((l) => l.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\r\n");
}
function baixar(nome, conteudo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = nome; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const dh = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }) : "");

export default function Admin() {
  const [senha, setSenha] = useState("");
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState("todas");
  const [busy, setBusy] = useState("");
  const [etiquetas, setEtiquetas] = useState(false);
  const [tipos, setTipos] = useState({});

  async function carregar(e) {
    e?.preventDefault();
    setErro("");
    setBusy("lista");
    try {
      const r = await fetch("/api/admin/reservas", { headers: { "x-admin-key": senha }, cache: "no-store" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || "Falha ao carregar.");
      setLista(j.reservas);
    } catch (err) {
      setErro(err.message);
    } finally {
      setBusy("");
    }
  }

  async function mudar(chave, status, obsAtual) {
    let obs = obsAtual;
    if (status === "recusada") {
      const el = document.getElementById(`obs-${chave}`);
      obs = el?.value ?? obsAtual;
    }
    setBusy(chave);
    try {
      const r = await fetch("/api/admin/status", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-key": senha },
        body: JSON.stringify({ chave, status, obs }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || "Falha ao salvar.");
      setLista((l) => l.map((x) => (x.chave === chave ? { ...x, status, obs_fck: obs } : x)));
    } catch (err) {
      setErro(err.message);
    } finally {
      setBusy("");
    }
  }

  const tipoDe = (r) => tipos[r.chave] ?? r.envio?.tipo ?? (r.envio?.rastreio ? "correio" : "");

  async function salvarEntrega(r) {
    const chave = r.chave;
    const entrega = tipoDe(r);
    const rastreio = entrega === "correio" ? (document.getElementById(`rastreio-${chave}`)?.value || "").trim() : "";
    setBusy(chave);
    setErro("");
    try {
      const resp = await fetch("/api/admin/status", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-key": senha },
        body: JSON.stringify({ chave, status: r.status, obs: r.obs_fck, entrega, rastreio }),
      });
      const j = await resp.json();
      if (!resp.ok) throw new Error(j.erro || "Falha ao salvar.");
      const cod = rastreio.replace(/\s+/g, "").toUpperCase();
      const envio = !entrega ? undefined : entrega === "maos" ? { tipo: "maos" } : { tipo: "correio", ...(cod ? { rastreio: cod, postado_em: r.envio?.postado_em || new Date().toISOString() } : {}) };
      setLista((l) => l.map((x) => (x.chave === chave ? { ...x, envio } : x)));
      setTipos((t) => { const n = { ...t }; delete n[chave]; return n; });
    } catch (err) {
      setErro(err.message);
    } finally {
      setBusy("");
    }
  }

  const ativas = useMemo(() => (lista || []).filter((r) => r.status !== "cancelada"), [lista]);
  const tot = useMemo(() => {
    const s = (k, arr = ativas) => arr.reduce((a, r) => a + (r[k] || 0), 0);
    const conf = ativas.filter((r) => r.status === "confirmada");
    return {
      reservas: ativas.length, confirmadas: conf.length,
      pendentes: ativas.filter((r) => r.status === "pendente").length,
      pessoas: s("pessoas"), q05: s("qtd_0_5"), q610: s("qtd_6_10"), q11: s("qtd_11"),
      premiados: s("pessoas_premiadas"), trofeus: ativas.reduce((a, r) => a + contarTrofeus(r.premiados), 0), valor: s("valor_total"), valorConf: s("valor_total", conf),
    };
  }, [ativas]);
  const visiveis = (lista || []).filter((r) => filtro === "todas" || r.status === filtro);

  function exportarReservas() {
    baixar("bonenkai-2026-reservas.csv", csv([
      ["Protocolo", "Situação", "Responsável", "CPF", "Telefone", "E-mail", "Associação", "0-5 anos", "6-10 anos", "11+ anos", "Pessoas", "Premiados", "Acompanhantes", "Valor", "Enviado em", "Atualizado em", "Recado FCK", "Rastreio", "Destinatário", "CEP", "Rua", "Número", "Complemento", "Bairro", "Cidade", "UF"],
      ...(lista || []).map((r) => [r.protocolo, rotStatus[r.status], r.responsavel_nome, formatarCpf(r.cpf), r.responsavel_telefone, r.responsavel_email, r.associacao, r.qtd_0_5, r.qtd_6_10, r.qtd_11, r.pessoas, r.pessoas_premiadas, r.acompanhantes, r.valor_total, dh(r.criado_em), dh(r.atualizado_em), r.obs_fck, (r.envio?.tipo === "maos" ? "Em mãos" : r.envio?.rastreio), r.endereco?.nome, r.endereco?.cep, r.endereco?.rua, r.endereco?.numero, r.endereco?.complemento, r.endereco?.bairro, r.endereco?.cidade, r.endereco?.uf]),
    ]));
  }
  function exportarPremiados() {
    baixar("bonenkai-2026-premiados.csv", csv([
      ["Atleta", "Ranking", "Modalidade", "Código", "Categoria", "Associação (ranking)", "Escola", "Reserva", "Situação", "Responsável", "Telefone", "Troféus"],
      ...ativas.flatMap((r) => (r.premiados || []).map((c) => [c.name, rotuloDivisao(c.div), c.mod, c.code, c.cat, c.assoc, c.school || "", r.protocolo, rotStatus[r.status], r.responsavel_nome, r.responsavel_telefone, trofeusDe(c)])),
    ]));
  }

  if (!lista) {
    return (
      <form className="cartao acesso" onSubmit={carregar}>
        <h2>Painel da FCK</h2>
        <p className="intro">Acesso restrito à Federação.</p>
        <div className="cpf-linha">
          <input type="password" placeholder="Senha" value={senha} onChange={(e) => setSenha(e.target.value)} aria-label="Senha" style={{ flex: "1 1 200px", padding: "11px 12px", border: "1px solid var(--cinza-300)", borderRadius: 8 }} />
          <button className="botao" disabled={busy === "lista"}>{busy === "lista" ? "Entrando…" : "Entrar"}</button>
        </div>
        {erro && <div className="alerta erro">{erro}</div>}
      </form>
    );
  }

  const paraEtiqueta = (lista || []).filter((r) => r.endereco && r.envio?.tipo !== "maos" && r.status !== "cancelada" && r.status !== "recusada" && (filtro === "todas" || r.status === filtro));
  const cepFmt = (c) => String(c || "").replace(/^(\d{5})(\d{3})$/, "$1-$2");

  if (etiquetas) {
    return (
      <div className="etiquetas-pagina">
        <section className="cartao nao-imprimir">
          <h2>Etiquetas dos envelopes</h2>
          <p className="intro">
            {paraEtiqueta.length} etiqueta(s) para reservas {filtro === "todas" ? "ativas (exceto canceladas e recusadas)" : `na situação “${rotStatus[filtro]}”`}.
            No celular ou computador, clique em Imprimir e escolha a impressora. Cada folha A4 leva 8 etiquetas (2 por 4).
          </p>
          <div className="acoes">
            <button className="botao" onClick={() => window.print()} disabled={!paraEtiqueta.length}>Imprimir etiquetas</button>
            <button className="botao sec" onClick={() => setEtiquetas(false)}>Voltar ao painel</button>
          </div>
        </section>
        <div className="etiquetas-folha">
          {paraEtiqueta.map((r) => (
            <div className="etiqueta" key={r.chave}>
              <div className="et-para">Destinatário</div>
              <div className="et-nome">{r.endereco.nome}</div>
              <div>{r.endereco.rua}, {r.endereco.numero}{r.endereco.complemento ? ` · ${r.endereco.complemento}` : ""}</div>
              <div>{r.endereco.bairro}</div>
              <div className="et-cep">CEP {cepFmt(r.endereco.cep)} · {r.endereco.cidade}/{r.endereco.uf}</div>
              <div className="et-rodape">Bonenkai FCK 2026 · {r.associacao} · {r.protocolo}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <>
      <section className="cartao">
        <h2>Resumo</h2>
        <div className="resumo-pessoas">
          <span className="pilula">{tot.reservas} reservas</span>
          <span className="pilula" style={{ background: "var(--verde-claro)" }}>{tot.confirmadas} confirmadas</span>
          <span className="pilula" style={{ background: "#fff4d6" }}>{tot.pendentes} em análise</span>
          <span className="pilula">{tot.pessoas} pessoas ({tot.q05} de 0-5 · {tot.q610} de 6-10 · {tot.q11} de 11+)</span>
          <span className="pilula ouro">{tot.trofeus} troféus · {tot.premiados} atletas premiados</span>
          <span className="pilula">Previsto {brl(tot.valor)}</span>
          <span className="pilula" style={{ background: "var(--verde-claro)" }}>Confirmado {brl(tot.valorConf)}</span>
        </div>
        <div className="acoes">
          <button className="botao sec" onClick={carregar} disabled={busy === "lista"}>Atualizar</button>
          <button className="botao sec" onClick={exportarReservas}>Baixar reservas (CSV)</button>
          <button className="botao sec" onClick={exportarPremiados}>Baixar premiados (CSV)</button>
          <button className="botao" onClick={() => setEtiquetas(true)}>Gerar etiquetas</button>
          <select value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar por situação" style={{ width: "auto" }}>
            <option value="todas">Todas as situações</option>
            {STATUS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {erro && <div className="alerta erro">{erro}</div>}
      </section>

      {visiveis.length === 0 && <section className="cartao"><p style={{ margin: 0 }}>Nenhuma reserva nesta situação.</p></section>}

      {visiveis.map((r) => (
        <section className="cartao" key={r.chave}>
          <div className="acoes" style={{ justifyContent: "space-between" }}>
            <div>
              <div className="titulo" style={{ fontSize: 24, fontWeight: 700 }}>{r.associacao}</div>
              <div style={{ fontSize: 14, color: "var(--cinza-600)" }}>
                {r.protocolo} · {r.responsavel_nome} · CPF {formatarCpf(r.cpf)} · {r.responsavel_telefone}{r.responsavel_email ? ` · ${r.responsavel_email}` : ""}
              </div>
              {r.endereco ? (
                <div style={{ fontSize: 13 }}>📮 {r.endereco.nome} · {r.endereco.rua}, {r.endereco.numero}{r.endereco.complemento ? ` · ${r.endereco.complemento}` : ""} · {r.endereco.bairro} · {r.endereco.cidade}/{r.endereco.uf} · CEP {cepFmt(r.endereco.cep)}</div>
              ) : <div style={{ fontSize: 13, color: "var(--cinza-600)" }}>📮 Sem endereço de envio informado.</div>}
              <div style={{ fontSize: 13, color: "var(--cinza-600)" }}>Enviado {dh(r.criado_em)} · atualizado {dh(r.atualizado_em)}</div>
            </div>
            <span className={`status ${r.status}`}>{rotStatus[r.status]}</span>
          </div>
          <div className="resumo-pessoas">
            <span className="pilula">0-5: {r.qtd_0_5}</span>
            <span className="pilula">6-10: {r.qtd_6_10}</span>
            <span className="pilula">11+: {r.qtd_11}</span>
            <span className="pilula">{r.pessoas} pessoas · {contarTrofeus(r.premiados)} troféus · {r.pessoas_premiadas} atletas premiados · {r.acompanhantes} acompanhantes</span>
            <span className="pilula" style={{ background: "var(--preto)", color: "#fff", borderColor: "var(--preto)" }}>{brl(r.valor_total)}</span>
          </div>
          {r.premiados?.length > 0 && (
            <div className="tabela-wrap">
              <table>
                <thead><tr><th>Atleta</th><th>Ranking</th><th>Modalidade</th><th>Cód.</th><th>Categoria</th><th>Associação</th></tr></thead>
                <tbody>
                  {r.premiados.map((c) => (
                    <tr key={c.id}><td><strong>{c.name}</strong></td><td>{rotuloDivisao(c.div)}</td><td>{c.mod}</td><td>{c.code}</td><td>{c.cat}</td><td>{c.assoc}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="acoes">
            <a className="botao sec" href={`/api/admin/comprovante?chave=${encodeURIComponent(r.chave)}&key=${encodeURIComponent(senha)}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
              Ver comprovante
            </a>
            {r.selfie && (
              <a className="botao sec" href={`/api/admin/selfie?chave=${encodeURIComponent(r.chave)}&key=${encodeURIComponent(senha)}`} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
                Ver selfie
              </a>
            )}
            <button className="botao" style={{ background: "var(--verde)" }} disabled={busy === r.chave || r.status === "confirmada"} onClick={() => mudar(r.chave, "confirmada", r.obs_fck)}>Confirmar pagamento</button>
            <button className="botao sec" disabled={busy === r.chave} onClick={() => mudar(r.chave, "recusada", r.obs_fck)}>Recusar</button>
            {r.status !== "pendente" && <button className="link" disabled={busy === r.chave} onClick={() => mudar(r.chave, "pendente", r.obs_fck)}>Voltar para análise</button>}
            {r.status !== "cancelada" && <button className="link" disabled={busy === r.chave} onClick={() => mudar(r.chave, "cancelada", r.obs_fck)}>Cancelar reserva</button>}
          </div>
          <div className="campo">
            <label htmlFor={`obs-${r.chave}`}>Recado ao responsável (aparece para ele ao entrar com o CPF)</label>
            <input id={`obs-${r.chave}`} type="text" defaultValue={r.obs_fck || ""} placeholder="Ex.: valor pago não confere com o total" />
            <button type="button" className="link" style={{ justifySelf: "start" }} onClick={() => mudar(r.chave, r.status, document.getElementById(`obs-${r.chave}`).value)}>Salvar recado</button>
          </div>
          <div className="campo">
            <label htmlFor={`entrega-${r.chave}`}>📦 Entrega dos ingressos (só você define; o responsável vê quando a reserva está confirmada)</label>
            <select id={`entrega-${r.chave}`} value={tipoDe(r)} onChange={(e) => setTipos((t) => ({ ...t, [r.chave]: e.target.value }))}>
              <option value="">A definir</option>
              <option value="correio">Correio</option>
              <option value="maos">Em mãos (retirada na Federação)</option>
            </select>
            {tipoDe(r) === "correio" && (
              <input id={`rastreio-${r.chave}`} type="text" defaultValue={r.envio?.rastreio || ""} placeholder="Código de rastreio, ex.: AA123456789BR (deixe vazio até postar)" maxLength={24} />
            )}
            <button type="button" className="link" style={{ justifySelf: "start" }} disabled={busy === r.chave} onClick={() => salvarEntrega(r)}>Salvar entrega</button>
          </div>
        </section>
      ))}
    </>
  );
}
