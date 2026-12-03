"use client";

import { Fragment, useMemo, useState } from "react";
import { cpfValido, formatarCpf, soDigitos } from "@/lib/cpf";
import {
  FAIXAS, MAX_POR_FAIXA, PAGAMENTO, DIVISOES, MODALIDADES,
  calcularTotal, brl, rotuloDivisao,
} from "@/lib/evento";
import { CAMPEOES, CAMPEAO_POR_ID, ASSOCIACOES, chavePessoa, chaveClube } from "@/lib/campeoes";
import "./premiados.css";

const OPCOES_QTD = Array.from({ length: MAX_POR_FAIXA + 1 }, (_, i) => i);
const ROTULO_STATUS = {
  pendente: "Comprovante em análise",
  confirmada: "Reserva confirmada",
  recusada: "Pagamento não confirmado",
  cancelada: "Reserva cancelada",
};

function dataHora(iso) {
  try {
    return new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
  } catch { return ""; }
}

// Reduz fotos grandes para caber no envio (máx. ~2000px, JPEG).
async function prepararArquivo(file) {
  if (!file || !file.type.startsWith("image/") || file.type === "image/heic" || file.type === "image/heif") return file;
  if (file.size < 1.2 * 1024 * 1024 && file.type === "image/jpeg") return file;
  try {
    const bmp = await createImageBitmap(file);
    const esc = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * esc);
    c.height = Math.round(bmp.height * esc);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}

function FichaCampeao({ c }) {
  return (
    <div className="ficha">
      <div className="medalha" aria-hidden="true">1º</div>
      <div>
        <div className="quem">
          {c.name}<span className="tag">Campeão</span>
        </div>
        <div className="linhas">
          <span><b>Cód. {c.code}</b> · {rotuloDivisao(c.div)} · {c.mod}</span>
          <span>{c.cat}</span>
          <span>Associação: {c.assoc}{c.school ? ` · Escola: ${c.school}` : ""}</span>
        </div>
      </div>
    </div>
  );
}

function LinhaPremiado({ n, linha, onChange, onRemover, tomados, usadosAqui, bloqueado, clubePadrao }) {
  const [busca, setBusca] = useState("");
  // Sem escolha própria, segue o clube informado no passo 1 ("" = todos os clubes).
  const clube = linha.clube === undefined ? clubePadrao : linha.clube;
  const modalidades = linha.div === "E" ? MODALIDADES.filter((m) => m !== "Kata Equipe") : MODALIDADES;
  const lista = useMemo(() => {
    if (!linha.div || !linha.mod) return [];
    const b = busca.trim().toUpperCase();
    return CAMPEOES.filter((c) => c.div === linha.div && c.mod === linha.mod)
      .filter((c) => !clube || c.assoc === clube)
      .filter((c) => !b || `${c.name} ${c.code} ${c.cat} ${c.assoc}`.toUpperCase().includes(b));
  }, [linha.div, linha.mod, busca, clube]);
  const clubes = useMemo(() => {
    const set = new Set(CAMPEOES.filter((c) => (!linha.div || c.div === linha.div) && (!linha.mod || c.mod === linha.mod)).map((c) => c.assoc));
    if (clube) set.add(clube);
    return [...set].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [linha.div, linha.mod, clube]);
  const sel = linha.id ? CAMPEAO_POR_ID[linha.id] : null;

  return (
    <div className="premiado">
      <div className="premiado-topo">
        <span className="n">Premiado {n}</span>
        {!bloqueado && <button type="button" className="link" onClick={onRemover}>Remover</button>}
      </div>
      <div className="seletores">
        <div className="campo">
          <label htmlFor={`div-${linha.k}`}>Ranking</label>
          <select id={`div-${linha.k}`} value={linha.div} disabled={bloqueado}
            onChange={(e) => onChange({ ...linha, div: e.target.value, mod: "", id: "" })}>
            <option value="">Escolha…</option>
            {DIVISOES.map((d) => <option key={d.chave} value={d.chave}>{d.rotulo}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`mod-${linha.k}`}>Modalidade</label>
          <select id={`mod-${linha.k}`} value={linha.mod} disabled={bloqueado || !linha.div}
            onChange={(e) => onChange({ ...linha, mod: e.target.value, id: "" })}>
            <option value="">Escolha…</option>
            {modalidades.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor={`clb-${linha.k}`}>Clube</label>
          <select id={`clb-${linha.k}`} value={clube} disabled={bloqueado}
            onChange={(e) => onChange({ ...linha, clube: e.target.value, id: linha.id && e.target.value && CAMPEAO_POR_ID[linha.id]?.assoc !== e.target.value ? "" : linha.id })}>
            <option value="">Todos os clubes</option>
            {clubes.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="campo campeao">
          <label htmlFor={`cmp-${linha.k}`}>Campeão (1º lugar)</label>
          {linha.div && linha.mod && !bloqueado && (
            <input type="text" placeholder="Filtrar por nome, código ou associação" value={busca}
              onChange={(e) => setBusca(e.target.value)} aria-label="Filtrar campeões" />
          )}
          <select id={`cmp-${linha.k}`} value={linha.id} disabled={bloqueado || !linha.mod}
            onChange={(e) => onChange({ ...linha, id: e.target.value })}>
            <option value="">{!linha.mod ? "Escolha o ranking e a modalidade" : lista.length ? `Escolha entre ${lista.length} campeões…` : "Nenhum campeão com esse filtro"}</option>
            {sel && !lista.some((c) => c.id === sel.id) && (
              <option value={sel.id}>{sel.name} — Cód. {sel.code}</option>
            )}
            {lista.map((c) => {
              const ocupado = tomados.has(c.id);
              const repetido = usadosAqui.has(c.id) && c.id !== linha.id;
              return (
                <option key={c.id} value={c.id} disabled={ocupado || repetido}>
                  {c.name} — Cód. {c.code} · {c.cat} · {c.assoc}
                  {ocupado ? " (já reservado)" : repetido ? " (já incluído)" : ""}
                </option>
              );
            })}
          </select>
        </div>
      </div>
      {sel && <FichaCampeao c={sel} />}
    </div>
  );
}

let contador = 0;
const novaLinha = (p = {}) => ({ k: ++contador, div: p.div || "", mod: p.mod || "", id: p.id || "" });

export default function Formulario() {
  const [etapa, setEtapa] = useState("cpf"); // cpf | form | feito
  const [cpf, setCpf] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [info, setInfo] = useState(null); // {prazo, encerrado, reserva, tomados}
  const [f, setF] = useState(null);
  const [linhas, setLinhas] = useState([]);
  const [arquivo, setArquivo] = useState(null);
  const [salvo, setSalvo] = useState(null);

  async function acessar(e) {
    e.preventDefault();
    setErro("");
    if (!cpfValido(cpf)) return setErro("CPF inválido. Confira os 11 números.");
    setCarregando(true);
    try {
      const r = await fetch("/api/acesso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cpf }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || "Falha ao consultar.");
      setInfo({ ...j, tomados: new Set(j.tomados || []) });
      const rv = j.reserva;
      setF({
        responsavel_nome: rv?.responsavel_nome || j.professor?.nome || "",
        responsavel_telefone: rv?.responsavel_telefone || "",
        responsavel_email: rv?.responsavel_email || "",
        associacao: rv?.associacao || j.professor?.associacao || "",
        qtd_0_5: rv?.qtd_0_5 ?? 0,
        qtd_6_10: rv?.qtd_6_10 ?? 0,
        qtd_11: rv?.qtd_11 ?? 0,
        aceite: Boolean(rv),
      });
      setLinhas((rv?.premiados || []).map((p) => novaLinha(p)));
      setArquivo(null);
      setEtapa("form");
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  const reserva = info?.reserva;
  const bloqueado = Boolean(info?.encerrado || reserva?.status === "confirmada");
  const total = f ? calcularTotal(f) : 0;
  const pessoas = f ? FAIXAS.reduce((s, x) => s + Number(f[x.chave] || 0), 0) : 0;
  const selecionados = linhas.map((l) => CAMPEAO_POR_ID[l.id]).filter(Boolean);
  const pessoasPremiadas = new Set(selecionados.map(chavePessoa).filter(Boolean)).size;
  const equipes = selecionados.filter((c) => c.mod === "Kata Equipe").length;
  const acompanhantes = Math.max(0, pessoas - pessoasPremiadas);
  const excesso = pessoasPremiadas > pessoas;
  // Clube da reserva (passo 1), no nome unificado; "" se não bater com nenhum clube dos rankings.
  const clubePadrao = f ? (ASSOCIACOES.find((a) => chaveClube(a) === chaveClube(f.associacao)) || "") : "";
  const usadosAqui = new Set(linhas.map((l) => l.id).filter(Boolean));
  const set = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function enviar(e) {
    e.preventDefault();
    setErro("");
    if (f.responsavel_nome.trim().length < 3) return setErro("Informe o nome completo do responsável.");
    if (soDigitos(f.responsavel_telefone).length < 10) return setErro("Informe o telefone/WhatsApp com DDD.");
    if (!f.associacao.trim()) return setErro("Informe a associação.");
    if (pessoas < 1) return setErro("Escolha a quantidade de pessoas da reserva.");
    if (linhas.some((l) => !l.id)) return setErro("Há premiado sem campeão escolhido. Escolha o campeão ou remova a linha.");
    if (excesso) return setErro(`Há ${pessoasPremiadas} atletas premiados para ${pessoas} pessoa(s). Aumente a reserva.`);
    if (!arquivo && !reserva?.tem_comprovante) return setErro("Anexe o comprovante de pagamento.");
    if (!f.aceite) return setErro("Marque a confirmação sobre a retirada dos troféus.");
    setCarregando(true);
    try {
      const fd = new FormData();
      fd.append("dados", JSON.stringify({
        ...f, cpf,
        qtd_0_5: Number(f.qtd_0_5), qtd_6_10: Number(f.qtd_6_10), qtd_11: Number(f.qtd_11),
        premiados: linhas.map((l) => l.id),
      }));
      if (arquivo) fd.append("comprovante", await prepararArquivo(arquivo));
      const r = await fetch("/api/reserva", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || (r.status === 413 ? "Arquivo grande demais. Envie um comprovante menor." : "Falha ao salvar."));
      setSalvo(j.reserva);
      setInfo((o) => ({ ...o, reserva: j.reserva }));
      setArquivo(null);
      setEtapa("feito");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
    }
  }

  if (etapa === "cpf") {
    return (
      <div className="apresentacao">
        <section className="trofeu-historia" aria-labelledby="titulo-trofeu">
          <h2 id="titulo-trofeu">Troféu Durci Nascimento Mérito Esportivo</h2>
          <p className="homenageados">
            Homenagem aos atletas campeões dos Rankings Estaduais das <strong>Divisões A e B</strong> e do <strong>Ranking Escolar</strong>,
            dirigentes, árbitros, clubes e demais pessoas premiadas pela FCK.
          </p>
          <div className="historia-texto">
            <p>
              Criado em 2009 com o nome de <strong>Troféu Santa Catarina Mérito Esportivo</strong>, o prêmio nasceu para reconhecer os atletas,
              árbitros e dirigentes que mais se destacaram no karatê catarinense ao longo de cada temporada. A iniciativa partiu do Professor
              Durci da Silva Nascimento, então presidente da FCK, que também instituiu em Santa Catarina o Bonenkai, a festa de encerramento do ano do karatê catarinense.
            </p>
            <p>
              Em 2022, a premiação passou a se chamar <strong>Troféu Durci Nascimento Mérito Esportivo</strong>, em homenagem ao seu idealizador,
              que presidiu a FCK de 2006 a 2021 e dedicou mais de quatro décadas ao karatê. Entregar este troféu a cada ano é também uma forma
              de seguir o caminho que ele ajudou a construir.
            </p>
          </div>
        </section>
        <form className="cartao acesso acesso-inicial" onSubmit={acessar}>
          <p className="confirmacao-prazo">Confirmação até <strong>10/12/2026</strong></p>
          <h2>Acesso pelo CPF</h2>
          <p className="acesso-orientacao" id="acesso-orientacao">
            Acesso apenas para o professor principal do clube vinculado à FCK e previamente cadastrado pela Federação.
          </p>
          <label className="acesso-label" htmlFor="cpf">CPF do professor</label>
          <div className="cpf-linha">
            <input id="cpf" type="text" inputMode="numeric" autoComplete="off" placeholder="000.000.000-00"
              value={cpf} onChange={(e) => setCpf(formatarCpf(e.target.value))} aria-describedby="acesso-orientacao" required />
            <button className="botao" disabled={carregando}>{carregando ? "Consultando…" : "Entrar"}</button>
          </div>
          <p className="acesso-contato">CPF não cadastrado? Entre em contato com a FCK pelo <a href="mailto:fckarateoficial@gmail.com">fckarateoficial@gmail.com</a>.</p>
          {erro && <div className="alerta erro" role="alert">{erro}</div>}
        </form>
      </div>
    );
  }

  if (etapa === "feito" && salvo) {
    return (
      <section className="cartao">
        <h2>Reserva enviada</h2>
        <div className="alerta ok">
          <strong>Recebemos sua reserva e o comprovante.</strong>
          A FCK vai conferir o pagamento. Use o mesmo CPF para consultar a situação ou fazer ajustes até 10/12.
        </div>
        <div>
          <div className="rotulo">Protocolo</div>
          <div className="protocolo">{salvo.protocolo}</div>
        </div>
        <div className="resumo-pessoas">
          <span className="pilula">{salvo.pessoas} pessoa(s)</span>
          <span className="pilula ouro">{salvo.pessoas_premiadas} premiado(s)</span>
          <span className="pilula">{salvo.acompanhantes} acompanhante(s)</span>
          <span className="pilula">Total {brl(salvo.valor_total)}</span>
        </div>
        {salvo.premiados?.length > 0 && (
          <div style={{ display: "grid", gap: 10 }}>
            {salvo.premiados.map((c) => <FichaCampeao key={c.id} c={c} />)}
          </div>
        )}
        <div className="aviso-id">
          <p><strong>Lembrete:</strong> cada troféu é entregue somente ao próprio atleta premiado, com documento de identificação com foto no dia do evento.</p>
        </div>
        <div className="acoes">
          <button className="botao sec" onClick={() => setEtapa("form")}>Ver ou alterar a reserva</button>
          <button className="link" onClick={() => { setEtapa("cpf"); setCpf(""); setInfo(null); }}>Sair</button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={enviar} style={{ display: "grid", gap: 20 }}>
      {reserva && (
        <div className="cartao">
          <div className="acoes" style={{ justifyContent: "space-between" }}>
            <div>
              <div className="rotulo">Reserva {reserva.protocolo}</div>
              <div style={{ fontSize: 14, color: "var(--cinza-600)" }}>Última alteração: {dataHora(reserva.atualizado_em)}</div>
            </div>
            <span className={`status ${reserva.status}`}>{ROTULO_STATUS[reserva.status] || reserva.status}</span>
          </div>
          {reserva.status === "confirmada" && (
            <div className="alerta ok">Pagamento conferido pela FCK. Para mudar algo agora, fale com a Federação.</div>
          )}
          {reserva.status === "recusada" && (
            <div className="alerta erro">
              <strong>A FCK não conseguiu confirmar o pagamento.</strong>
              {reserva.obs_fck || "Confira o valor e envie um novo comprovante."}
            </div>
          )}
          {reserva.obs_fck && reserva.status !== "recusada" && <div className="alerta info">Recado da FCK: {reserva.obs_fck}</div>}
        </div>
      )}
      {info?.encerrado && <div className="alerta erro">O prazo terminou em 10/12/2026. A reserva está somente para consulta.</div>}

      <section className="cartao">
        <h2><span className="passo">1</span>Responsável pela reserva</h2>
        <div className="grade">
          <div className="campo">
            <label htmlFor="nome">Nome completo</label>
            <input id="nome" type="text" autoComplete="name" value={f.responsavel_nome} onChange={set("responsavel_nome")} disabled={bloqueado} />
          </div>
          <div className="campo">
            <label htmlFor="cpf-fixo">CPF</label>
            <input id="cpf-fixo" type="text" value={formatarCpf(cpf)} disabled />
          </div>
          <div className="campo">
            <label htmlFor="tel">Telefone / WhatsApp</label>
            <input id="tel" type="tel" autoComplete="tel" placeholder="(47) 99999-9999" value={f.responsavel_telefone} onChange={set("responsavel_telefone")} disabled={bloqueado} />
          </div>
          <div className="campo">
            <label htmlFor="email">E-mail <span className="ajuda">(opcional)</span></label>
            <input id="email" type="email" autoComplete="email" value={f.responsavel_email} onChange={set("responsavel_email")} disabled={bloqueado} />
          </div>
          <div className="campo" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="assoc">Associação</label>
            <input id="assoc" type="text" list="lista-assoc" value={f.associacao} onChange={set("associacao")} disabled={bloqueado} placeholder="Comece a digitar para ver a lista" />
            <datalist id="lista-assoc">{ASSOCIACOES.map((a) => <option key={a} value={a} />)}</datalist>
          </div>
        </div>
      </section>

      <section className="cartao">
        <h2><span className="passo">2</span>Lugares no jantar</h2>
        <p className="intro">Informe quantas pessoas vão, incluindo os atletas premiados.</p>
        <div className="faixas">
          {FAIXAS.map((x) => (
            <div className="faixa" key={x.chave}>
              <div>
                <div className="nome">{x.rotulo}</div>
                <div className="preco">{x.preco ? `${brl(x.preco)} por pessoa` : "Não paga"}</div>
              </div>
              <select value={f[x.chave]} onChange={set(x.chave)} disabled={bloqueado} aria-label={`Quantidade: ${x.rotulo}`}>
                {OPCOES_QTD.map((i) => <option key={i} value={i}>{i}</option>)}
              </select>
              <div className="sub">{brl(Number(f[x.chave]) * x.preco)}</div>
            </div>
          ))}
        </div>
        <div className="total">
          <div>
            <div style={{ fontWeight: 600 }}>Valor total a pagar</div>
            <div className="det">{pessoas} pessoa(s) na reserva</div>
          </div>
          <div className="valor">{brl(total)}</div>
        </div>
      </section>

      <section className="cartao">
        <h2><span className="passo">3</span>Pagamento e comprovante</h2>
        <div className="pagamento">
          <div className="rotulo">Dados para pagamento</div>
          {PAGAMENTO ? (
            <dl>{PAGAMENTO.map((p) => (<Fragment key={p.rotulo}><dt>{p.rotulo}</dt><dd>{p.valor}</dd></Fragment>))}</dl>
          ) : (
            <p style={{ margin: 0, color: "var(--cinza-600)" }}>Os dados de pagamento serão publicados aqui em breve.</p>
          )}
          <p style={{ margin: 0, fontSize: 14 }}>Pague <strong>{brl(total)}</strong> e anexe o comprovante até <strong>quinta-feira, 10/12/2026</strong>.</p>
        </div>
        <div className={`upload ${arquivo || reserva?.tem_comprovante ? "tem" : ""}`}>
          <div className="campo" style={{ flex: "1 1 260px" }}>
            <label htmlFor="comp">Comprovante de pagamento</label>
            <input id="comp" type="file" accept="image/*,application/pdf" disabled={bloqueado}
              onChange={(e) => setArquivo(e.target.files?.[0] || null)} />
            <span className="ajuda">Foto, print ou PDF, até 3,5 MB. Fotos grandes são reduzidas automaticamente.</span>
          </div>
          {(arquivo || reserva?.tem_comprovante) && (
            <div className="arq">
              {arquivo ? `Novo: ${arquivo.name}` : `Já enviado: ${reserva.comprovante_nome}`}
              {!arquivo && reserva?.tem_comprovante && !bloqueado && (
                <div className="ajuda" style={{ fontWeight: 400 }}>Anexe outro só se quiser substituir.</div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="cartao">
        <h2><span className="passo">4</span>Quem da reserva recebe troféu</h2>
        <p className="intro">
          Inclua cada atleta da reserva que é campeão (1º lugar) no Ranking Estadual da Divisão A, da Divisão B ou no Ranking Escolar.
          Os demais são acompanhantes e não precisam de nome.
        </p>
        {linhas.map((l, i) => (
          <LinhaPremiado key={l.k} n={i + 1} linha={l} bloqueado={bloqueado}
            tomados={info.tomados} usadosAqui={usadosAqui} clubePadrao={clubePadrao}
            onChange={(nl) => setLinhas((ls) => ls.map((x) => (x.k === l.k ? nl : x)))}
            onRemover={() => setLinhas((ls) => ls.filter((x) => x.k !== l.k))} />
        ))}
        {!bloqueado && (
          <div>
            <button type="button" className="botao sec" onClick={() => setLinhas((ls) => [...ls, novaLinha()])}>
              + Adicionar premiado
            </button>
          </div>
        )}
        {linhas.length === 0 && <p style={{ margin: 0, color: "var(--cinza-600)" }}>Nenhum premiado nesta reserva até agora.</p>}
        <div className="resumo-pessoas">
          <span className="pilula">{pessoas} pessoa(s) reservadas</span>
          <span className={`pilula ${excesso ? "ruim" : "ouro"}`}>{pessoasPremiadas} atleta(s) premiado(s)</span>
          <span className="pilula">{acompanhantes} acompanhante(s)</span>
          {equipes > 0 && <span className="pilula ouro">{equipes} troféu(s) de equipe</span>}
        </div>
        {excesso && <div className="alerta erro">Há mais atletas premiados do que pessoas na reserva. Aumente as quantidades no passo 2.</div>}
        <p style={{ margin: 0, fontSize: 13, color: "var(--cinza-600)" }}>
          O atleta campeão em mais de uma categoria conta como uma pessoa só. Troféu de Kata Equipe é recebido por um atleta da equipe presente na reserva.
        </p>
        <div className="aviso-id">
          <p>
            <strong>Atenção:</strong> o atleta que vai receber o troféu deve apresentar <strong>documento de identificação com foto</strong> no dia do evento.
            Somente o próprio atleta pode retirar o seu troféu.
          </p>
        </div>
        <label className="check">
          <input type="checkbox" checked={f.aceite} onChange={set("aceite")} disabled={bloqueado} />
          Li e concordo: cada troféu só será entregue ao próprio atleta, mediante documento de identificação.
        </label>
      </section>

      {erro && <div className="alerta erro" role="alert">{erro}</div>}
      <div className="acoes">
        {!bloqueado && (
          <button className="botao grande" disabled={carregando}>
            {carregando ? "Enviando…" : reserva ? "Salvar alterações" : "Enviar reserva"}
          </button>
        )}
        <button type="button" className="link" onClick={() => { setEtapa("cpf"); setCpf(""); setInfo(null); setErro(""); }}>Sair</button>
      </div>
    </form>
  );
}
