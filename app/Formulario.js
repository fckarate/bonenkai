"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { cpfValido, formatarCpf, soDigitos } from "@/lib/cpf";
import {
  EVENTO, FAIXAS, MAX_POR_FAIXA, PAGAMENTO, DIVISOES, MODALIDADES,
  calcularTotal, brl, rotuloDivisao,
} from "@/lib/evento";
import { CAMPEOES, CAMPEAO_POR_ID, chavePessoa, chaveClube, clubeDaAssociacao, contarTrofeus } from "@/lib/campeoes";
import { MAX_COMPROVANTE_MB, MAX_COMPROVANTE_BYTES } from "@/lib/comprovante-regras";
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

// Selfie: reduz para ~900px em JPEG (fica com poucos KB e segue junto com a reserva).
async function reduzirSelfie(file) {
  const bmp = await createImageBitmap(file);
  const esc = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * esc);
  c.height = Math.round(bmp.height * esc);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.82));
  if (!blob) throw new Error("falha");
  return new File([blob], "selfie.jpg", { type: "image/jpeg" });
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

function SelecaoCampeoes({ linhas, setLinhas, bloqueado, clubePadrao, ocupadoPor, reservadoPor, outraCategoria }) {
  const [aba, setAba] = useState("");
  const [busca, setBusca] = useState("");
  const doClube = useMemo(
    () => CAMPEOES.filter((c) => clubePadrao && chaveClube(c.assoc) === chaveClube(clubePadrao)),
    [clubePadrao]
  );
  const divisoes = DIVISOES.filter((d) => doClube.some((c) => c.div === d.chave));
  const divAtual = divisoes.some((d) => d.chave === aba) ? aba : (divisoes[0]?.chave || "");
  const marcados = new Set(linhas.map((l) => l.id).filter(Boolean));
  const ordemMod = (m) => MODALIDADES.indexOf(m);

  const grupos = useMemo(() => {
    const b = busca.trim().toUpperCase();
    const mapa = new Map();
    for (const c of doClube) {
      if (c.div !== divAtual) continue;
      const individual = c.mod !== "Kata Equipe";
      const chave = individual ? chavePessoa(c) : "__EQUIPES__";
      if (!mapa.has(chave)) mapa.set(chave, { chave, nome: individual ? c.name : "Equipes (Kata Equipe)", titulos: [] });
      mapa.get(chave).titulos.push(c);
    }
    return [...mapa.values()]
      .filter((g) => !b || `${g.nome} ${g.titulos.map((t) => `${t.code} ${t.cat}`).join(" ")}`.toUpperCase().includes(b))
      .map((g) => ({ ...g, titulos: g.titulos.sort((x, y) => ordemMod(x.mod) - ordemMod(y.mod)) }))
      .sort((x, y) => (x.chave === "__EQUIPES__") - (y.chave === "__EQUIPES__") || x.nome.localeCompare(y.nome, "pt-BR"));
  }, [doClube, divAtual, busca]);

  const livre = (c) => !ocupadoPor(c);
  function alternar(c) {
    setLinhas((ls) => (ls.some((x) => x.id === c.id) ? ls.filter((x) => x.id !== c.id) : [...ls, novaLinha({ div: c.div, mod: c.mod, id: c.id })]));
  }
  function marcarTodos(g) {
    setLinhas((ls) => {
      const tem = new Set(ls.map((x) => x.id));
      const novos = g.titulos.filter((c) => !tem.has(c.id) && livre(c)).map((c) => novaLinha({ div: c.div, mod: c.mod, id: c.id }));
      return [...ls, ...novos];
    });
  }
  const selecionados = linhas.map((l) => CAMPEAO_POR_ID[l.id]).filter(Boolean);

  if (!doClube.length) {
    return <p className="vazio-campeoes">Não encontramos campeões do seu clube nos rankings de 2026. Se isso estiver errado, fale com a FCK.</p>;
  }

  return (
    <div className="selecao">
      <div className="abas" role="tablist" aria-label="Ranking">
        {divisoes.map((d) => {
          const n = contarTrofeus(selecionados.filter((c) => c.div === d.chave));
          return (
            <button key={d.chave} type="button" role="tab" aria-selected={divAtual === d.chave}
              className={divAtual === d.chave ? "aba ativa" : "aba"} onClick={() => setAba(d.chave)}>
              {d.rotulo}{n > 0 && <span className="aba-n">{n}</span>}
              <small>{doClube.filter((c) => c.div === d.chave).length} títulos</small>
            </button>
          );
        })}
      </div>
      <input className="busca-campeoes" type="text" placeholder="Buscar atleta por nome ou código" value={busca}
        onChange={(e) => setBusca(e.target.value)} aria-label="Buscar atleta" />
      <div className="atletas">
        {grupos.length === 0 && <p className="vazio-campeoes">Nenhum atleta encontrado.</p>}
        {grupos.map((g) => {
          const faltam = g.titulos.filter((c) => !marcados.has(c.id) && livre(c)).length;
          return (
            <div className="atleta" key={g.chave}>
              <div className="atleta-topo">
                <b>{g.nome}</b>
                {!bloqueado && g.titulos.length > 1 && faltam > 0 && (
                  <button type="button" className="link" onClick={() => marcarTodos(g)}>Marcar todos os títulos ({g.titulos.length})</button>
                )}
              </div>
              {g.titulos.map((c) => {
                const onde = ocupadoPor(c);
                const marcado = marcados.has(c.id);
                const outra = marcado && outraCategoria(c);
                return (
                  <label key={c.id} className={`titulo ${marcado ? "marcado" : ""} ${onde ? "ocupado" : ""}`}>
                    <input type="checkbox" checked={marcado} disabled={bloqueado || (Boolean(onde) && !marcado)} onChange={() => alternar(c)} />
                    <span>
                      <b>{c.mod}</b> · {c.cat}{c.mod === "Kata Equipe" ? " · 4 troféus" : ""}
                      <small>Cód. {c.code}{c.school ? ` · Escola: ${c.school}` : ""}</small>
                      {onde && !marcado && <em>{reservadoPor(c) ? `Já reservado por ${reservadoPor(c)}` : "Troféu já reservado em outra reserva"}</em>}
                      {outra && <em>{outra}</em>}
                    </span>
                  </label>
                );
              })}
            </div>
          );
        })}
      </div>
      {selecionados.length > 0 && (
        <div className="escolhidos conferencia">
          <h3>Confira os atletas marcados ({contarTrofeus(selecionados)} {contarTrofeus(selecionados) === 1 ? "troféu" : "troféus"})</h3>
          <p>Veja se todos os que estarão presentes estão aqui, separados por ranking.</p>
          {DIVISOES.map((d) => {
            const lista = selecionados.filter((c) => c.div === d.chave).sort((x, y) => x.name.localeCompare(y.name, "pt-BR") || ordemMod(x.mod) - ordemMod(y.mod));
            if (!lista.length) return null;
            return (
              <div className="conf-grupo" key={d.chave}>
                <h4>{d.rotulo} <span>{contarTrofeus(lista)}</span></h4>
                <ul>
                  {lista.map((c) => (
                    <li key={c.id}>
                      <span><b>{c.name}</b> · {c.mod}{c.mod === "Kata Equipe" ? " · 4 troféus" : ""}<small>{c.cat}</small></span>
                      {!bloqueado && <button type="button" className="link" onClick={() => alternar(c)}>Remover</button>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Selfie pela webcam/câmera do aparelho (sem abrir o seletor de arquivos).
function CameraSelfie({ selfie, selfieUrl, onFoto }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [aberta, setAberta] = useState(false);
  const [msg, setMsg] = useState("");
  const [semCamera, setSemCamera] = useState(false);

  const fechar = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setAberta(false);
  };
  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => {
    if (aberta && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [aberta]);

  async function abrir() {
    setMsg("");
    if (!navigator.mediaDevices?.getUserMedia) { setSemCamera(true); return; }
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 } }, audio: false });
      setAberta(true);
    } catch {
      setSemCamera(true);
      setMsg("Não consegui abrir a câmera. Permita o acesso à câmera no navegador e tente de novo.");
    }
  }
  function capturar() {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d").drawImage(v, 0, 0);
    c.toBlob((b) => { if (b) onFoto(new File([b], "selfie.jpg", { type: "image/jpeg" })); }, "image/jpeg", 0.9);
    fechar();
  }

  if (aberta) {
    return (
      <div className="camera">
        <video ref={videoRef} playsInline muted autoPlay className="camera-video" />
        <div className="camera-acoes">
          <button type="button" className="botao" onClick={capturar}>📸 Tirar foto</button>
          <button type="button" className="link" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    );
  }
  return (
    <div className="selfie-area">
      {selfieUrl ? <img className="selfie-previa" src={selfieUrl} alt="Prévia da sua selfie" /> : <div className="selfie-vazia" aria-hidden="true">Sua foto aparece aqui</div>}
      <div className="selfie-acoes">
        <button type="button" className="botao selfie-botao" onClick={abrir}>{selfie ? "Tirar outra selfie" : "📷 Abrir câmera"}</button>
        {semCamera && (
          <label className="link selfie-alt">
            Usar a câmera do celular
            <input type="file" accept="image/*" capture="user" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFoto(f); }} hidden />
          </label>
        )}
        {msg && <span className="ajuda">{msg}</span>}
        <span className="ajuda">A câmera abre aqui mesmo, no computador ou no celular. Permita o acesso quando o navegador pedir.</span>
      </div>
    </div>
  );
}

function Encerrado({ onSair }) {
  return (
    <section className="encerrado" role="alert" aria-labelledby="titulo-encerrado">
      <div className="encerrado-cadeado" aria-hidden="true">🔒</div>
      <h2 id="titulo-encerrado">Reservas encerradas</h2>
      <p className="encerrado-sub">Não é mais possível reservar nem editar reservas</p>
      <p className="encerrado-texto">
        O prazo terminou em <b>10/12/2026, às 18h</b>. Novas reservas e alterações em reservas já feitas foram finalizadas.
        Em caso de dúvida, fale com a FCK.
      </p>
      <div className="encerrado-botoes">
        <a className="botao" href="/verificar">Ver quem já reservou</a>
        <a className="botao sec" href="mailto:fckarateoficial@gmail.com">Falar com a FCK</a>
      </div>
      <div className="encerrado-fato"><span>{EVENTO.data}</span><span>{EVENTO.local}</span></div>
      <button type="button" className="link" onClick={onSair}>Sair</button>
    </section>
  );
}

function Rastreio({ reserva }) {
  const [copiado, setCopiado] = useState(false);
  if (reserva?.status !== "confirmada") return null;
  const tipo = reserva.envio?.tipo || (reserva.envio?.rastreio ? "correio" : "");
  const cod = reserva.envio?.rastreio;
  async function copiar() {
    try { await navigator.clipboard.writeText(cod); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch {}
  }
  return (
    <div className="rastreio" role="status">
      <div className="rastreio-topo"><span aria-hidden="true">✅</span><b>Reserva confirmada</b></div>
      {tipo === "maos" && (
        <div className="rastreio-linha"><span aria-hidden="true">🤝</span><b>Ingressos para retirada em mãos na Federação</b></div>
      )}
      {tipo === "correio" && cod && (
        <>
          <div className="rastreio-linha"><span aria-hidden="true">📦</span><b>Ingressos postados no correio</b></div>
          <div className="rastreio-codigo">
            <small>Código de rastreio</small>
            <strong>{cod}</strong>
            <div className="rastreio-botoes">
              <button type="button" className="botao sec" onClick={copiar}>{copiado ? "Copiado!" : "Copiar código"}</button>
              <a className="botao" href={`https://rastreamento.correios.com.br/app/index.php?objeto=${encodeURIComponent(cod)}`} target="_blank" rel="noreferrer">Acompanhar nos Correios</a>
            </div>
          </div>
          {reserva.envio?.postado_em && <small className="rastreio-data">Postado em {dataHora(reserva.envio.postado_em)}</small>}
        </>
      )}
      {tipo === "correio" && !cod && (
        <p className="rastreio-aguarde">Os ingressos serão enviados pelo correio para o endereço informado. Assim que forem postados, o código de rastreio aparece aqui.</p>
      )}
      {!tipo && (
        <p className="rastreio-aguarde">A FCK vai informar aqui como você receberá os ingressos (pelo correio ou em mãos, na Federação).</p>
      )}
    </div>
  );
}

function Convite() {
  return (
  <section className="convite" aria-labelledby="titulo-convite">
      <h2 id="titulo-convite">Reservas Bonenkai FCK 2026</h2>
      <p className="convite-texto">
        A Federação Catarinense de Karatê tem a honra de receber seu clube, filiados e familiares para a outorga do{" "}
        <b>Troféu Durci Nascimento Mérito Esportivo 2026</b>. Uma noite para celebrar quem fez o karatê catarinense
        crescer em 2026: atletas campeões, professores, árbitros, dirigentes e as famílias que caminham junto. A sua
        presença torna esta noite ainda mais especial.
      </p>
      <ul className="convite-itens">
        <li>
          <small>Local</small>
          <b>{EVENTO.local}</b>
          <span>{EVENTO.endereco}</span>
        </li>
        <li>
          <small>{EVENTO.data}</small>
          <b>Recepção às {EVENTO.recepcao.replace("Recepção a partir das ", "")}</b>
          <span>Entrega dos troféus às {EVENTO.entrega.replace("Entrega dos troféus a partir das ", "")}</span>
        </li>
        <li className="convite-prazo">
          <small>Data limite para reservas</small>
          <b>10/12/2026 às 18h</b>
          <span>Quinta-feira · garanta o seu lugar</span>
        </li>
      </ul>
    </section>
  );
}

function Avisos() {
  return (
  <section className="bloco avisos" aria-labelledby="avisos-titulo">
      <h2 id="avisos-titulo">Atenção: leia antes de reservar</h2>
      <ul>
        <li><span aria-hidden="true">👥</span><p><b>Todos os presentes entram na reserva</b>, independente da idade. Crianças de 0 a 5 anos não pagam, mas precisam constar.</p></li>
        <li><span aria-hidden="true">🧾</span><p><b>O comprovante de pagamento é obrigatório.</b> Sem anexar o comprovante, a reserva não é concluída.</p></li>
        <li><span aria-hidden="true">⏰</span><p><b>Após o prazo final (10/12/2026, às 18h), o sistema fecha.</b> Depois dessa data não será mais possível fazer reservas.</p></li>
        <li><span aria-hidden="true">🏆</span><p><b>Indique todos os atletas campeões</b> nas suas respectivas categorias, um a um, título por título. Cada título individual conta como um troféu e cada Kata Equipe conta como 4, então não deixe nenhum de fora.</p></li>
      </ul>
    </section>
  );
}

let contador = 0;
const novaLinha = (p = {}) => ({ k: ++contador, div: p.div || "", mod: p.mod || "", id: p.id || "" });

const SESSAO_CHAVE = "bonenkai_sessao";
const SESSAO_MS = 30 * 60 * 1000; // sai do sistema após 30 minutos sem atividade
function lerSessao() {
  try {
    const v = JSON.parse(sessionStorage.getItem(SESSAO_CHAVE) || "null");
    return v && v.cpf && Date.now() - v.t < SESSAO_MS ? v : null;
  } catch { return null; }
}
function gravarSessao(cpf) {
  try { sessionStorage.setItem(SESSAO_CHAVE, JSON.stringify({ cpf, t: Date.now() })); } catch {}
}
function limparSessao() {
  try { sessionStorage.removeItem(SESSAO_CHAVE); } catch {}
}

export default function Formulario({ encerradoInicial = false }) {
  const [etapa, setEtapa] = useState("cpf"); // cpf | lista | form | feito
  useEffect(() => {
    document.body.classList.toggle("interna", etapa !== "cpf");
    return () => document.body.classList.remove("interna");
  }, [etapa]);
  const [soPremiados, setSoPremiados] = useState(false);
  const [reservaAtual, setReservaAtual] = useState(null); // null = nova reserva
  const [cpf, setCpf] = useState("");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [restaurando, setRestaurando] = useState(false);
  const [info, setInfo] = useState(null); // {professor, prazo, encerrado, reservas, tomados}
  const [f, setF] = useState(null);
  const [linhas, setLinhas] = useState([]);
  const [arquivo, setArquivo] = useState(null);
  const [salvo, setSalvo] = useState(null);
  const [progresso, setProgresso] = useState(null);
  const [selfie, setSelfie] = useState(null);
  const [selfieUrl, setSelfieUrl] = useState("");

  // Abre uma reserva existente ou, sem argumento, uma nova em branco (sem comprovante).
  function abrirReserva(rv, dados = info) {
    const contato = rv || dados.reservas[dados.reservas.length - 1];
    setReservaAtual(rv);
    setF({
      responsavel_nome: dados.professor?.nome || contato?.responsavel_nome || "",
      responsavel_telefone: contato?.responsavel_telefone || "",
      responsavel_email: contato?.responsavel_email || "",
      endereco_nome: contato?.endereco?.nome || dados.professor?.nome || "",
      endereco_cep: contato?.endereco?.cep || "",
      endereco_rua: contato?.endereco?.rua || "",
      endereco_numero: contato?.endereco?.numero || "",
      endereco_complemento: contato?.endereco?.complemento || "",
      endereco_bairro: contato?.endereco?.bairro || "",
      endereco_cidade: contato?.endereco?.cidade || "",
      endereco_uf: contato?.endereco?.uf || "",
      associacao: clubeDaAssociacao(dados.professor?.associacao),
      qtd_0_5: rv?.qtd_0_5 ?? 0,
      qtd_6_10: rv?.qtd_6_10 ?? 0,
      qtd_11: rv?.qtd_11 ?? 0,
      aceite: Boolean(rv),
    });
    setLinhas((rv?.premiados || []).map((p) => novaLinha(p)));
    setArquivo(null);
    setSalvo(null);
    setErro("");
    setEtapa("form");
    window.scrollTo({ top: 0 });
  }

  function verLista() {
    setErro("");
    setEtapa("lista");
    window.scrollTo({ top: 0 });
  }

  function sair() {
    limparSessao();
    setEtapa("cpf"); setCpf(""); setInfo(null); setReservaAtual(null); setErro("");
  }

  async function entrar(cpfEntrada, silencioso = false) {
    setCarregando(true);
    try {
      const r = await fetch("/api/acesso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cpf: cpfEntrada }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || "Falha ao consultar.");
      const dados = { ...j, reservas: j.reservas || [], tomados: j.tomados || [] };
      gravarSessao(cpfEntrada);
      setInfo(dados);
      if (dados.reservas.length || dados.encerrado) setEtapa("lista");
      else abrirReserva(null, dados);
    } catch (err) {
      if (silencioso) limparSessao(); else setErro(err.message);
    } finally {
      setCarregando(false);
      setRestaurando(false);
    }
  }

  async function acessar(e) {
    e.preventDefault();
    setErro("");
    if (!cpfValido(cpf)) return setErro("CPF inválido. Confira os 11 números.");
    await entrar(cpf);
  }

  // Ao recarregar a página, volta para a área logada se a última atividade foi há menos de 30 minutos.
  useEffect(() => {
    const v = lerSessao();
    if (!v) return;
    setRestaurando(true);
    setCpf(formatarCpf(v.cpf));
    entrar(v.cpf, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Enquanto o professor usa o sistema, renova o tempo da sessão.
  useEffect(() => {
    if (etapa === "cpf") return;
    let ultimo = 0;
    const renova = () => {
      const agora = Date.now();
      if (agora - ultimo < 15000) return;
      ultimo = agora;
      gravarSessao(cpf.replace(/\D/g, ""));
    };
    const evs = ["click", "keydown", "touchstart", "scroll"];
    evs.forEach((e) => window.addEventListener(e, renova, { passive: true }));
    return () => evs.forEach((e) => window.removeEventListener(e, renova));
  }, [etapa, cpf]);

  const reserva = reservaAtual;
  const reservas = info?.reservas || [];
  const ativas = reservas.filter((r) => r.status !== "cancelada").length;
  const numero = reserva ? reservas.findIndex((r) => r.chave === reserva.chave) + 1 : reservas.length + 1;
  const outrasMinhas = reservas.map((r, i) => ({ ...r, n: i + 1 }))
    .filter((r) => r.chave !== reserva?.chave && r.status !== "cancelada");

  // Diz onde este troféu já está; "" quando está livre.
  function ocupadoPor(c) {
    const r = outrasMinhas.find((x) => (x.premiados || []).some((p) => p.id === c.id));
    if (r) return `(${c.mod}) já está na sua Reserva ${r.n} (${r.protocolo}). O mesmo troféu não pode ser incluído de novo.`;
    const t = (info?.tomados || []).find((p) => p.id === c.id);
    if (t) return `(${c.mod}) já foi reservado por ${t.por || "outro responsável"}. Fale com a FCK se houver engano.`;
    return "";
  }

  // Nome do outro professor do clube que já reservou este troféu.
  function reservadoPor(c) {
    return (info?.tomados || []).find((p) => p.id === c.id)?.por || "";
  }

  // Mesmo atleta, outra categoria, em reserva diferente: é mais um troféu, sem novo lugar.
  function outraCategoria(c) {
    const k = chavePessoa(c);
    const r = k && outrasMinhas.find((x) => (!reserva || x.criado_em < reserva.criado_em) && (x.premiados || []).some((p) => chavePessoa(p) === k));
    return r ? `${c.name} já está na sua Reserva ${r.n} por outra categoria. Este é mais um troféu e não ocupa um novo lugar no jantar.` : "";
  }
  // Em reserva enviada só mudam os atletas premiados; novo comprovante apenas se a FCK recusar o pagamento.
  const bloqueado = Boolean(info?.encerrado || reserva);
  const premiadosBloqueados = Boolean(info?.encerrado || reserva?.status === "cancelada");
  const reenvio = Boolean(!info?.encerrado && reserva?.status === "recusada");
  const podeAnexar = !reserva ? !info?.encerrado : reenvio;
  const podeEnviar = !premiadosBloqueados;
  const total = f ? calcularTotal(f) : 0;
  const pessoas = f ? FAIXAS.reduce((s, x) => s + Number(f[x.chave] || 0), 0) : 0;
  const selecionados = linhas.map((l) => CAMPEAO_POR_ID[l.id]).filter(Boolean);
  const clubePadrao = clubeDaAssociacao(info?.professor?.associacao);
  const trofeus = contarTrofeus(selecionados);
  const doJantar = selecionados.filter((c) => !outraCategoria(c));
  const pessoasPremiadas = new Set(doJantar.map(chavePessoa).filter(Boolean)).size;
  const equipes = selecionados.filter((c) => c.mod === "Kata Equipe").length;
  const acompanhantes = Math.max(0, pessoas - pessoasPremiadas);
  const excesso = pessoasPremiadas > pessoas;
  const usadosAqui = new Set(linhas.map((l) => l.id).filter(Boolean));
  async function buscarCep(valor) {
    const cep = soDigitos(valor);
    if (cep.length !== 8) return;
    try {
      const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const j = await r.json();
      if (j.erro) return;
      setF((o) => ({
        ...o,
        endereco_rua: o.endereco_rua || j.logradouro || "",
        endereco_bairro: o.endereco_bairro || j.bairro || "",
        endereco_cidade: o.endereco_cidade || j.localidade || "",
        endereco_uf: o.endereco_uf || j.uf || "",
      }));
    } catch {}
  }
  const set = (k) => (e) => setF((o) => ({ ...o, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  function escolherArquivo(e) {
    setErro("");
    const novo = e.target.files?.[0] || null;
    if (novo?.size > MAX_COMPROVANTE_BYTES) {
      setArquivo(null);
      e.target.value = "";
      setErro(`O arquivo deve ter até ${MAX_COMPROVANTE_MB} MB. Se houver vários comprovantes, reúna todos em um único PDF dentro desse limite.`);
      return;
    }
    setArquivo(novo);
  }

  async function usarSelfie(novo) {
    setErro("");
    if (!novo || !novo.type.startsWith("image/")) return setErro("A selfie deve ser uma foto (imagem).");
    try {
      const pronta = await reduzirSelfie(novo);
      if (selfieUrl) URL.revokeObjectURL(selfieUrl);
      setSelfie(pronta);
      setSelfieUrl(URL.createObjectURL(pronta));
    } catch {
      setSelfie(null);
      setSelfieUrl("");
      setErro("Não foi possível usar essa foto. Tire a selfie de novo.");
    }
  }

  async function enviarComprovante(file) {
    setProgresso(0);
    const inicio = await fetch("/api/comprovante", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cpf, chave: reserva?.chave, nome: file.name, tipo: file.type, tamanho: file.size }),
    });
    const envio = await inicio.json().catch(() => ({}));
    if (!inicio.ok) throw new Error(envio.erro || "Não foi possível iniciar o envio do comprovante.");
    for (let posicao = 0, parte = 0; posicao < file.size; posicao += envio.parte_bytes, parte++) {
      const fd = new FormData();
      fd.append("cpf", cpf);
      fd.append("token", envio.token);
      if (reserva?.chave) fd.append("chave", reserva.chave);
      fd.append("parte", String(parte));
      fd.append("arquivo", file.slice(posicao, posicao + envio.parte_bytes), "parte");
      let resposta;
      for (let tentativa = 0; tentativa < 2; tentativa++) {
        try {
          const r = await fetch("/api/comprovante", { method: "POST", body: fd });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.erro || "Falha ao enviar o comprovante. Tente novamente.");
          resposta = true;
          break;
        } catch (err) { if (tentativa === 1) throw err; }
      }
      if (resposta) setProgresso(Math.round(Math.min(posicao + envio.parte_bytes, file.size) / file.size * 100));
    }
    return envio.token;
  }

  async function enviar(e) {
    e.preventDefault();
    setErro("");
    if (f.responsavel_nome.trim().length < 3) return setErro("Informe o nome completo do responsável.");
    if (soDigitos(f.responsavel_telefone).length < 10) return setErro("Informe o telefone/WhatsApp com DDD.");
    if (!reserva && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.responsavel_email.trim())) return setErro("Informe um e-mail válido do responsável pela reserva.");
    if (!f.associacao.trim()) return setErro("Informe a associação.");
    {
      if (f.endereco_nome.trim().length < 3) return setErro("Informe o nome de quem recebe os ingressos.");
      if (soDigitos(f.endereco_cep).length !== 8) return setErro("Informe o CEP do endereço de envio dos ingressos.");
      if (!f.endereco_rua.trim() || !f.endereco_numero.trim() || !f.endereco_bairro.trim() || !f.endereco_cidade.trim() || f.endereco_uf.trim().length !== 2)
        return setErro("Complete o endereço de envio dos ingressos (rua, número, bairro, cidade e UF).");
    }
    if (pessoas < 1) return setErro("Escolha a quantidade de pessoas da reserva.");
    if (linhas.some((l) => !l.id)) return setErro("Há premiado sem campeão escolhido. Escolha o campeão ou remova a linha.");
    if (excesso) return setErro(reserva
      ? `Há mais atletas premiados (${pessoasPremiadas}) do que pessoas nesta reserva (${pessoas}). Para incluir mais pessoas, faça uma nova reserva.`
      : `Há ${pessoasPremiadas} atletas premiados para ${pessoas} pessoa(s). Aumente a quantidade de pessoas no passo 2.`);
    if (!arquivo && (!reserva || reenvio)) return setErro(reenvio ? "Anexe o novo comprovante de pagamento." : "Anexe o comprovante de pagamento.");
    if (!reserva && !selfie) return setErro("Tire a selfie para confirmar que é você, o professor, enviando a reserva.");
    if (linhas.length > 0 && !f.aceite) return setErro("Marque a confirmação sobre a retirada dos troféus.");
    setCarregando(true);
    try {
      const token = arquivo ? await enviarComprovante(await prepararArquivo(arquivo)) : null;
      const fd = new FormData();
      fd.append("dados", JSON.stringify({
        ...f, cpf,
        chave: reserva?.chave,
        comprovante_token: token,
        qtd_0_5: Number(f.qtd_0_5), qtd_6_10: Number(f.qtd_6_10), qtd_11: Number(f.qtd_11),
        premiados: linhas.map((l) => l.id),
      }));
      if (selfie && !reserva) fd.append("selfie", selfie);
      const r = await fetch("/api/reserva", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.erro || (r.status === 413 ? "Arquivo grande demais. Envie um comprovante menor." : "Falha ao salvar."));
      setSoPremiados(Boolean(reserva && !reenvio));
      setSalvo(j.reserva);
      setReservaAtual(j.reserva);
      setInfo((o) => ({
        ...o,
        reservas: o.reservas.some((x) => x.chave === j.reserva.chave)
          ? o.reservas.map((x) => (x.chave === j.reserva.chave ? j.reserva : x))
          : [...o.reservas, j.reserva],
      }));
      setArquivo(null);
      setSelfie(null);
      setSelfieUrl("");
      setEtapa("feito");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setErro(err.message);
    } finally {
      setCarregando(false);
      setProgresso(null);
    }
  }

  if (restaurando) {
    return <p className="restaurando" role="status">Carregando sua reserva…</p>;
  }

  if (etapa === "cpf") {
    return (
      <div className="landing">
        {encerradoInicial && (
          <div className="faixa-enc" role="alert">
            <b>🔒 Reservas encerradas</b>
            <span>O prazo terminou em 10/12/2026, às 18h. Não é mais possível reservar nem editar reservas.</span>
          </div>
        )}
        <section className="hero" aria-labelledby="titulo-evento">
          <div className="hero-fundo" aria-hidden="true" />
          <div className="hero-conteudo">
            <span className="hero-selo">Troféu Durci Nascimento · Mérito Esportivo</span>
            <h1 id="titulo-evento">{EVENTO.nome}</h1>
            <p className="hero-sub">{EVENTO.subtitulo}</p>
            <p className="hero-texto"><b>Página de reservas.</b> Reserve o seu lugar e o de quem vai com você: atletas premiados, familiares, acompanhantes e demais convidados.</p>
            <ul className="hero-info">
              <li><span className="ico" aria-hidden="true">📅</span><div><b>{EVENTO.data}</b><small>Data do evento</small></div></li>
              <li><span className="ico" aria-hidden="true">🕠</span><div><b>{EVENTO.recepcao.replace("Recepção a partir das ", "")}</b><small>Recepção dos convidados</small></div></li>
              <li><span className="ico" aria-hidden="true">🏆</span><div><b>{EVENTO.entrega.replace("Entrega dos troféus a partir das ", "")}</b><small>Entrega dos troféus</small></div></li>
              <li><span className="ico" aria-hidden="true">📍</span><div><b>{EVENTO.local}</b><small>{EVENTO.endereco}</small></div></li>
            </ul>
          </div>
        </section>

        <div className="landing-grade">
          <div className="landing-coluna">
            <section className="bloco" aria-labelledby="como-funciona">
              <h2 id="como-funciona">Como funciona</h2>
              <ol className="passos">
                <li><span>1</span><div><b>Acesse com o CPF</b><p>O professor principal do clube entra com o CPF cadastrado pela FCK.</p></div></li>
                <li><span>2</span><div><b>Reserve os lugares</b><p>Informe quantas pessoas vão e indique os atletas que recebem troféu.</p></div></li>
                <li><span>3</span><div><b>Envie o comprovante</b><p>Pague por Pix e anexe o comprovante. A FCK confere e confirma.</p></div></li>
              </ol>
            </section>

            <a className="verificar-card verificar-destaque" href="/verificar">
              <span className="ico" aria-hidden="true">🔎</span>
              <div>
                <strong>Verificar reserva de atleta campeão do ranking</strong>
                <span>Ou reserva já realizada. Consulta pública, sem CPF.</span>
              </div>
              <i aria-hidden="true">→</i>
            </a>

          </div>

          <aside className="landing-lado">
            {encerradoInicial ? (
              <div className="acesso-cartao acesso-off">
                <span className="prazo-pill prazo-off">🔒 Reservas encerradas</span>
                <h2>Acesso por CPF</h2>
                <p className="acesso-sub">Desativado. Não aceita mais reservas nem edições.</p>
                <label className="acesso-label" htmlFor="cpf-off">CPF do professor</label>
                <div className="cpf-linha">
                  <input id="cpf-off" type="text" placeholder="000.000.000-00" disabled />
                  <button type="button" className="botao" disabled>Entrar</button>
                </div>
                <p className="acesso-contato">Dúvidas? Fale com a FCK pelo <a href="mailto:fckarateoficial@gmail.com">fckarateoficial@gmail.com</a>.</p>
              </div>
            ) : (
            <form className="acesso-cartao" onSubmit={acessar}>
              <span className="prazo-pill">⏳ Reservas até 10/12/2026, 18h</span>
              <h2>Faça sua reserva</h2>
              <p className="acesso-sub">Página de reservas · acesso pelo CPF</p>
              <p className="acesso-orientacao" id="acesso-orientacao">
                Acesso apenas para o professor principal do clube vinculado à FCK e previamente cadastrado pela Federação.
              </p>
              <label className="acesso-label" htmlFor="cpf">CPF do professor</label>
              <div className="cpf-linha">
                <input id="cpf" type="text" inputMode="numeric" autoComplete="off" placeholder="000.000.000-00"
                  value={cpf} onChange={(e) => setCpf(formatarCpf(e.target.value))} aria-describedby="acesso-orientacao" required />
                <button className="botao" disabled={carregando}>{carregando ? "Consultando…" : "Entrar"}</button>
              </div>
              {erro && <div className="alerta erro" role="alert">{erro}</div>}
              <p className="acesso-contato">CPF não cadastrado? Fale com a FCK pelo <a href="mailto:fckarateoficial@gmail.com">fckarateoficial@gmail.com</a>.</p>
            </form>
            )}
          </aside>
        </div>

        <section className="bloco trofeu-historia" aria-labelledby="titulo-trofeu">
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
      </div>
    );
  }

  if (etapa === "feito" && salvo) {
    return (
      <section className="cartao">
        <h2>{soPremiados ? "Premiados atualizados" : "Reserva enviada"}</h2>
        <div className="alerta ok">
          <strong>{soPremiados ? "A lista de atletas premiados foi salva." : "Recebemos sua reserva e o comprovante."}</strong>
          {soPremiados ? "As quantidades e o comprovante continuam os mesmos." : "A FCK vai conferir o pagamento. Com o mesmo CPF você consulta a situação e ajusta os atletas premiados até 10/12."}
        </div>
        <div>
          <div className="rotulo">Protocolo</div>
          <div className="protocolo">{salvo.protocolo}</div>
        </div>
        <div className="resumo-reserva">
          <h3>Resumo da reserva</h3>
          <ul>
            {FAIXAS.map((fx) => {
              const q = Number(salvo[fx.chave]) || 0;
              return (
                <li key={fx.chave}>
                  <span>{fx.rotulo}<small>{fx.preco ? brl(fx.preco) + " por pessoa" : "não paga"}</small></span>
                  <b className="qtd">{q}</b>
                  <span className="sub">{brl(q * fx.preco)}</span>
                </li>
              );
            })}
            <li className="soma">
              <span>Total</span>
              <b className="qtd">{salvo.pessoas}</b>
              <span className="sub">{brl(salvo.valor_total)}</span>
            </li>
          </ul>
          <p className="resumo-extra">
            {contarTrofeus(salvo.premiados)} troféu(s) · {salvo.pessoas_premiadas} atleta(s) premiado(s) · {salvo.acompanhantes} acompanhante(s)
          </p>
        </div>
        {salvo.premiados?.length > 0 && (
          <div className="premiados-final">
            <h3>Atletas campeões do ranking com premiação ({contarTrofeus(salvo.premiados)} {contarTrofeus(salvo.premiados) === 1 ? "troféu" : "troféus"})</h3>
            {DIVISOES.map((d) => {
              const lista = salvo.premiados.filter((c) => c.div === d.chave);
              if (!lista.length) return null;
              return (
                <div className="grupo-premiados" key={d.chave}>
                  <h4><span>{d.rotulo}</span><span>{contarTrofeus(lista)}</span></h4>
                  <ul>
                    {lista.map((c) => (
                      <li key={c.id}>
                        <b>{c.name}</b>
                        <span>{c.mod} · {c.cat}{c.school ? ` · Escola: ${c.school}` : ""}{c.mod === "Kata Equipe" ? " · 4 troféus" : ""}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
        <div className="aviso-id">
          <p><strong>Lembrete:</strong> cada troféu é entregue somente ao próprio atleta premiado, com documento de identificação com foto no dia do evento.</p>
        </div>
        <div className="acoes">
          <button className="botao" onClick={verLista}>Ver minhas reservas ({ativas})</button>
          <button className="botao sec" onClick={() => abrirReserva(salvo)}>Ver ou editar premiados</button>
          <button className="link" onClick={sair}>Sair</button>
        </div>
      </section>
    );
  }

  if (etapa === "lista") {
    return (
      <div style={{ display: "grid", gap: 20 }}>
      {info.encerrado ? <Encerrado onSair={sair} /> : <div className="landing"><Convite /></div>}
      {(!info.encerrado || reservas.length > 0) && (
      <section className="cartao">
        <h2>{info.encerrado ? "Minha reserva" : "Minhas reservas"}</h2>
        <div className="resumo-pessoas">
          <span className="pilula ouro">{ativas} reserva(s) feita(s)</span>
          <span className="pilula">{clubePadrao}</span>
        </div>
        {!info.encerrado && (
          <p className="subtitulo-etapa">
            Em reserva enviada você pode editar somente os atletas premiados. Para incluir mais pessoas, faça uma nova reserva, com o pagamento e o comprovante correspondentes.
          </p>
        )}
        {info.encerrado && <p className="subtitulo-etapa">Somente consulta.</p>}
        {reservas.length === 0 && <p style={{ margin: 0 }}>Nenhuma reserva feita.</p>}
        {reservas.map((r, i) => (
          <div className="reserva-item" key={r.chave}>
            <div className="acoes" style={{ justifyContent: "space-between" }}>
              <div>
                <div className="rotulo">Reserva {i + 1} · {r.protocolo}</div>
                <div className="ajuda">Enviada em {dataHora(r.criado_em)}</div>
              </div>
              <span className={`status ${r.status}`}>{ROTULO_STATUS[r.status] || r.status}</span>
            </div>
            <div className="resumo-pessoas">
              <span className="pilula">{r.pessoas} pessoa(s)</span>
              <span className="pilula ouro">{contarTrofeus(r.premiados)} troféu(s)</span>
              <span className="pilula">Total {brl(r.valor_total)}</span>
            </div>
            <Rastreio reserva={r} />
            <div><button type="button" className="botao sec" onClick={() => abrirReserva(r)}>{info.encerrado || r.status === "cancelada" ? "Ver reserva" : r.status === "recusada" ? "Enviar novo comprovante" : "Ver ou editar premiados"}</button></div>
          </div>
        ))}
        <div className="acoes">
          {!info.encerrado && <button type="button" className="botao grande" onClick={() => abrirReserva(null)}>+ Nova reserva</button>}
          {!info.encerrado && <button type="button" className="link" onClick={sair}>Sair</button>}
        </div>
      </section>
      )}
      </div>
    );
  }

  return (
    <form onSubmit={enviar} style={{ display: "grid", gap: 20 }}>
      <div className="landing">
        <Convite />
        <Avisos />
      </div>
      <h2 className="titulo-reserva">Faça sua reserva</h2>
      <p className="legenda-obrig"><span className="obrig" aria-hidden="true">*</span> campo obrigatório</p>
      {reserva && <Rastreio reserva={reserva} />}
      {reservas.length > 0 && (
        <div className="acoes" style={{ justifyContent: "space-between" }}>
          <span className="pilula ouro">{reserva ? `Reserva ${numero} de ${reservas.length}` : `Nova reserva (nº ${numero})`}</span>
          <button type="button" className="link" onClick={verLista} disabled={carregando}>← Minhas reservas ({ativas})</button>
        </div>
      )}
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
            <div className="alerta ok">Pagamento conferido pela FCK.</div>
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
      {info?.encerrado && <div className="alerta erro">O prazo terminou em 10/12/2026, às 18h. A reserva está somente para consulta.</div>}
      {reserva && !premiadosBloqueados && (
        <div className="alerta info">
          {reenvio
            ? "As quantidades não mudam. Anexe o novo comprovante no passo 4; os atletas premiados podem ser ajustados no passo 3."
            : "Você pode alterar somente os atletas premiados, no passo 3. As quantidades, o valor e o comprovante não mudam."}
        </div>
      )}

      <section className="cartao">
        <h2><span className="passo">1</span>Responsável pela reserva</h2>
        <div className="grade">
          <div className="campo">
            <label htmlFor="nome">Nome completo <span className="trava">🔒 preenchido pela FCK</span></label>
            <input id="nome" className="travado" type="text" value={f.responsavel_nome} disabled aria-disabled="true" />
          </div>
          <div className="campo">
            <label htmlFor="cpf-fixo">CPF</label>
            <input id="cpf-fixo" type="text" value={formatarCpf(cpf)} disabled />
          </div>
          <div className="campo">
            <label htmlFor="tel">Telefone / WhatsApp <span className="obrig" aria-hidden="true">*</span></label>
            <input id="tel" type="tel" autoComplete="tel" placeholder="(47) 99999-9999" value={f.responsavel_telefone} onChange={set("responsavel_telefone")} disabled={bloqueado} required />
          </div>
          <div className="campo">
            <label htmlFor="email">E-mail <span className="obrig" aria-hidden="true">*</span></label>
            <input id="email" type="email" autoComplete="email" value={f.responsavel_email} onChange={set("responsavel_email")} disabled={bloqueado} required />
          </div>
          <div className="campo" style={{ gridColumn: "1 / -1" }}>
            <label htmlFor="assoc">Clube / associação <span className="trava">🔒 preenchido pela FCK</span></label>
            <input id="assoc" className="travado" type="text" value={clubePadrao} disabled aria-disabled="true" />
            <span className="ajuda">Vem do seu cadastro na FCK e não pode ser alterado. Se estiver errado, fale com a Federação.</span>
          </div>
        </div>
      </section>

      <section className="cartao">
        <h2><span className="passo">2</span>Reservas <span className="obrig" aria-hidden="true">*</span></h2>
        <p className="intro">Informe a quantidade de pessoas, incluindo os atletas premiados.</p>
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

      <section className="cartao campeoes">
        <h2 className="titulo-campeoes"><span className="passo">3</span>Atletas campeões do ranking</h2>
        <ol className="campeoes-passos">
          <li><b>1.</b> Escolha o ranking.</li>
          <li><b>2.</b> Marque os títulos de cada atleta.</li>
        </ol>
        <div className="campeoes-obs" role="note">
          <span aria-hidden="true">⚠️</span>
          <p><b>Marque somente os atletas que estarão presentes no Bonenkai.</b> Quem não vai comparecer não deve ser marcado.</p>
        </div>
        <SelecaoCampeoes linhas={linhas} setLinhas={setLinhas} bloqueado={premiadosBloqueados}
          clubePadrao={clubePadrao} ocupadoPor={ocupadoPor} reservadoPor={reservadoPor} outraCategoria={outraCategoria} />
        <div className="resumo-pessoas">
          <span className="pilula">{pessoas} pessoa(s) reservadas</span>
          <span className="pilula ouro">{trofeus} troféu(s)</span>
          <span className={`pilula ${excesso ? "ruim" : ""}`}>{pessoasPremiadas} atleta(s) premiado(s)</span>
          <span className="pilula">{acompanhantes} acompanhante(s)</span>
          {equipes > 0 && <span className="pilula">{equipes} de equipe</span>}
        </div>
        {excesso && <div className="alerta erro">{reserva
          ? "Há mais atletas premiados do que pessoas nesta reserva. Para incluir mais pessoas, faça uma nova reserva."
          : "Há mais atletas premiados do que pessoas na reserva. Aumente as quantidades no passo 2."}</div>}
        <p style={{ margin: 0, fontSize: 13, color: "var(--cinza-600)" }}>
          Cada título individual vale um troféu e cada Kata Equipe vale 4 troféus. O atleta com mais de um troféu ocupa um só lugar no jantar. Os troféus de Kata Equipe são recebidos por atletas da equipe presentes na reserva.
        </p>
        <div className="aviso-id">
          <p>
            <strong>Atenção:</strong> o atleta que vai receber o troféu deve apresentar <strong>documento de identificação com foto</strong> no dia do evento.
            Somente o próprio atleta pode retirar o seu troféu.
          </p>
          <label className="check">
          <input type="checkbox" checked={f.aceite} onChange={set("aceite")} disabled={premiadosBloqueados} />
          <span>Li e concordo: cada troféu só será entregue ao próprio atleta, mediante documento de identificação.{linhas.length === 0 && <span className="ajuda"> (necessário só se houver atleta campeão)</span>}</span>
          </label>
        </div>
      </section>

      <section className="cartao comprovante-etapa">
        <h2><span className="passo">4</span>Pagamento e comprovante <span className="obrig" aria-hidden="true">*</span></h2>
        <div className="pagamento">
          <div className="rotulo">Dados para pagamento</div>
          {PAGAMENTO ? (
            <dl>{PAGAMENTO.map((p) => (<Fragment key={p.rotulo}><dt>{p.rotulo}</dt><dd>{p.valor}</dd></Fragment>))}</dl>
          ) : (
            <p style={{ margin: 0, color: "var(--cinza-600)" }}>Os dados de pagamento serão publicados aqui em breve.</p>
          )}
          <p style={{ margin: 0, fontSize: 14 }}>Pague <strong>{brl(total)}</strong> e anexe o comprovante até <strong>quinta-feira, 10/12/2026, até às 18h</strong>.</p>
        </div>
        <p className="comprovante-orientacao">
          Anexe <strong>um único arquivo</strong>. Se o pagamento foi feito em mais de uma transferência, reúna <strong>todos os comprovantes em um único PDF</strong> e anexe esse arquivo.
        </p>
        <div className={`upload comprovante-upload ${arquivo || reserva?.tem_comprovante ? "tem" : ""}`}>
          <div className="campo">
            <label className="comprovante-seletor" htmlFor="comp">{!podeAnexar ? "Comprovante de pagamento" : reenvio ? "Selecionar novo comprovante" : arquivo ? "Selecionar outro arquivo" : "Selecionar comprovante de pagamento"}</label>
            <input id="comp" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.pdf,.heic,.heif" disabled={!podeAnexar || carregando}
              onChange={escolherArquivo} aria-describedby="comp-ajuda" />
            <span id="comp-ajuda" className="ajuda">Uma imagem ou um PDF de até {MAX_COMPROVANTE_MB} MB. O PDF pode ter várias páginas, dentro desse limite.</span>
          </div>
          {(arquivo || reserva?.tem_comprovante) && (
            <div className="arq">
              {arquivo ? `Arquivo selecionado: ${arquivo.name}` : `Comprovante já anexado: ${reserva.comprovante_nome}`}
              <div className="ajuda">{arquivo ? `${(arquivo.size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} MB` : (reenvio ? "Selecione o novo comprovante." : "Comprovante enviado com a reserva.")}</div>
            </div>
          )}
        </div>
        {progresso !== null && (
          <div className="comprovante-progresso" role="status" aria-live="polite">
            <span>{progresso < 100 ? `Enviando comprovante: ${progresso}%` : "Comprovante enviado. Salvando a reserva…"}</span>
            <progress value={progresso} max="100" aria-label="Envio do comprovante" />
          </div>
        )}
      </section>

      {!reserva && !premiadosBloqueados && (
        <section className="cartao selfie-etapa">
          <h2><span className="passo">5</span>Confirmação de identidade <span className="obrig" aria-hidden="true">*</span></h2>
          <p className="intro">
            Para a FCK saber que é o professor mesmo quem está enviando a reserva, tire uma <strong>selfie agora</strong>, com o rosto bem visível.
          </p>
          <CameraSelfie selfie={selfie} selfieUrl={selfieUrl} onFoto={usarSelfie} />
          <p className="ajuda">A foto é usada apenas pela FCK para conferir a identidade do professor nesta reserva.</p>
        </section>
      )}

      {!premiadosBloqueados || !reserva ? (
        <section className="cartao endereco-etapa">
          <h2><span className="passo">6</span>Endereço para envio dos ingressos <span className="obrig" aria-hidden="true">*</span></h2>
          <p className="intro">Os ingressos serão enviados <strong>exatamente para este endereço</strong>, e não para o endereço do cadastro da FCK. Confira com atenção: ele vai direto na etiqueta do envelope, e a FCK não se responsabiliza por ingresso enviado a um endereço incorreto.</p>
          <div className="grade">
            <div className="campo" style={{ gridColumn: "1 / -1" }}>
              <label htmlFor="end-nome">Nome de quem recebe <span className="obrig" aria-hidden="true">*</span></label>
              <input id="end-nome" autoComplete="name" value={f.endereco_nome} onChange={set("endereco_nome")} disabled={Boolean(info?.encerrado)} />
            </div>
            <div className="campo">
              <label htmlFor="end-cep">CEP <span className="obrig" aria-hidden="true">*</span></label>
              <input id="end-cep" inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" value={f.endereco_cep}
                onChange={(e) => setF((o) => ({ ...o, endereco_cep: soDigitos(e.target.value).slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2") }))}
                onBlur={(e) => buscarCep(e.target.value)} disabled={Boolean(info?.encerrado)} />
            </div>
            <div className="campo" style={{ gridColumn: "span 2" }}>
              <label htmlFor="end-rua">Rua / avenida <span className="obrig" aria-hidden="true">*</span></label>
              <input id="end-rua" autoComplete="address-line1" value={f.endereco_rua} onChange={set("endereco_rua")} disabled={Boolean(info?.encerrado)} />
            </div>
            <div className="campo">
              <label htmlFor="end-num">Número <span className="obrig" aria-hidden="true">*</span></label>
              <input id="end-num" value={f.endereco_numero} onChange={set("endereco_numero")} disabled={Boolean(info?.encerrado)} />
            </div>
            <div className="campo">
              <label htmlFor="end-comp">Complemento</label>
              <input id="end-comp" placeholder="Apto, bloco, sala…" value={f.endereco_complemento} onChange={set("endereco_complemento")} disabled={Boolean(info?.encerrado)} />
            </div>
            <div className="campo">
              <label htmlFor="end-bairro">Bairro <span className="obrig" aria-hidden="true">*</span></label>
              <input id="end-bairro" value={f.endereco_bairro} onChange={set("endereco_bairro")} disabled={Boolean(info?.encerrado)} />
            </div>
            <div className="campo">
              <label htmlFor="end-cidade">Cidade <span className="obrig" aria-hidden="true">*</span></label>
              <input id="end-cidade" autoComplete="address-level2" value={f.endereco_cidade} onChange={set("endereco_cidade")} disabled={Boolean(info?.encerrado)} />
            </div>
            <div className="campo">
              <label htmlFor="end-uf">UF <span className="obrig" aria-hidden="true">*</span></label>
              <input id="end-uf" maxLength={2} placeholder="SC" value={f.endereco_uf} onChange={(e) => setF((o) => ({ ...o, endereco_uf: e.target.value.toUpperCase().replace(/[^A-Z]/g, "") }))} disabled={Boolean(info?.encerrado)} />
            </div>
          </div>
        </section>
      ) : null}

      {!bloqueado && (
        <div className="alerta ouro">
          <strong>Confira antes de enviar</strong>
          Depois do envio, as quantidades e o comprovante não podem ser alterados. Apenas os atletas premiados podem ser ajustados até 10/12, às 18h.
        </div>
      )}
      {erro && <div className="alerta erro" role="alert">{erro}</div>}
      <div className="acoes acoes-envio">
        {podeEnviar && (
          <button className="botao grande botao-envio" disabled={carregando}>
            {carregando ? "Enviando…" : reenvio ? "Enviar novo comprovante" : reserva ? "Salvar premiados" : "Enviar reserva"}
          </button>
        )}
        <button type="button" className="link" onClick={sair}>Sair</button>
      </div>
    </form>
  );
}
