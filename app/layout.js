import "./globals.css";
import { EVENTO } from "@/lib/evento";

export const metadata = {
  title: "BONENKAI 2026 · FEDERAÇÃO CATARINENSE DE KARATÊ",
  description: "Reserva e confirmação para o Bonenkai 2026 da Federação Catarinense de Karatê — Troféu Mérito Esportivo e Jantar Dançante.",
  icons: { icon: "/logo-fck.svg" },
};

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#087b32" };

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,700;0,800;0,900;1,900&family=Barlow:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link rel="stylesheet" href="/tema-fck.css" />
        <script src="/tema-fck.js" />
      </head>
      <body>
        <header className="topo">
          <div className="container topo-barra">
            <a className="identidade" href="https://www.instagram.com/federacaocatarinensedekarate/" target="_blank" rel="noopener noreferrer" aria-label="Instagram da Federação Catarinense de Karatê">
              <img className="crest" src="/brasao-fck.png" alt="" />
              <span>FEDERAÇÃO<br />CATARINENSE<br />DE KARATÊ</span>
            </a>
            <button className="tema" type="button" data-fck-theme-toggle aria-label="Alternar tema" title="Alternar tema">
              <span className="lua" aria-hidden="true">🌙</span>
              <span className="sol" aria-hidden="true">☀️</span>
            </button>
          </div>
        </header>
        <div className="container intro-evento">
          <h1>{EVENTO.nome}</h1>
          <p className="sub">{EVENTO.subtitulo}</p>
          <p className="sobre-reservas">{EVENTO.reservas}</p>
          <div className="evento-detalhes">
            <p className="local">{EVENTO.local}</p>
            <p className="evento-endereco">{EVENTO.endereco}</p>
            <p className="evento-data">{EVENTO.data}</p>
            <p className="evento-hora">{EVENTO.recepcao}</p>
            <p className="evento-hora">{EVENTO.entrega}</p>
          </div>
        </div>
        <main className="container">{children}</main>
        <footer className="rodape">
          <span>FEDERAÇÃO CATARINENSE DE KARATÊ · BONENKAI 2026</span>
        </footer>
      </body>
    </html>
  );
}
