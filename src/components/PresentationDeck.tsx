"use client";

import { useEffect, useState } from "react";
import { PRESENTATION_SLIDES, VENUE_PACKAGES } from "@/lib/presentationData";
import AppleEmoji from "@/components/AppleEmoji";

interface PresentationDeckProps {
  visible: boolean;
  slideIndex: number;
  focusPaused: boolean;
  selectedPackage: number;
  rouletteSpin: number;
}

const PRIZES = [
  "TRAGO SIN FILA",
  "BEBIDA DE CORTESÍA",
  "SHOT DE REGALO",
  "DESCUENTO EN BARRA",
];

function AnimatedCounter({ target, suffix = "%" }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    setVal(0);
    let cur = 0;
    const step = Math.max(1, Math.ceil(target / 20));
    const iv = window.setInterval(() => {
      cur += step;
      if (cur >= target) {
        cur = target;
        window.clearInterval(iv);
      }
      setVal(cur);
    }, 28);
    return () => window.clearInterval(iv);
  }, [target]);

  return (
    <span>
      {val}
      {suffix}
    </span>
  );
}

export default function PresentationDeck({
  visible,
  slideIndex,
  focusPaused,
  selectedPackage,
  rouletteSpin,
}: PresentationDeckProps) {
  const safeIndex = Math.max(0, Math.min(PRESENTATION_SLIDES.length - 1, slideIndex));
  const slide = PRESENTATION_SLIDES[safeIndex];
  const rouletteDeg = rouletteSpin * 945;
  const activePrize = PRIZES[rouletteSpin % PRIZES.length];

  return (
    <section
      className={`eko-deck-overlay ${visible ? "is-visible" : ""}`}
      aria-hidden={!visible}
    >
      <div className="eko-crt-scanlines" />

      {/* Barra superior estilo ventana Terminal D3KO */}
      <header className="eko-term-topbar">
        <div className="eko-term-brand">
          <img src="/logo.svg" alt="D3KO" className="eko-term-logo" />
          <span className="eko-term-tag">D3KO // ECOSISTEMA + EKO</span>
          <span className="eko-term-cat">&gt; {slide.category}</span>
        </div>
        <div className="eko-term-right">
          <span className="eko-term-counter">
            DIAPOSITIVA [{String(safeIndex + 1).padStart(2, "0")}/{String(PRESENTATION_SLIDES.length).padStart(2, "0")}]
          </span>
          <span className="eko-win-btns" aria-hidden="true">
            <span>_</span>
            <span>□</span>
            <span>×</span>
          </span>
        </div>
      </header>

      <div key={slide.id} className="eko-deck-body eko-slide-enter">
        {slide.id === "glocalizacion" && (
          <div className="eko-slide-col">
            <div className="eko-center-head">
              <span className="eko-kicker">&gt;&gt; CAMPAÑA OFICIAL DE LANZAMIENTO</span>
              <h1 className="eko-hero-title">
                POR UN MOMENTO SIENTES QUE <span className="eko-lime">NO HAY NADA MÁS</span>
                <span className="eko-term-cursor" />
              </h1>
            </div>

            <div className="eko-term-card eko-bracket-top eko-motion-box">
              <div className="eko-win-subbar">
                <span>RUTA_GLOCALIZACION.SYS</span>
                <span className="eko-lime">ESTADO: EN PRODUCCIÓN</span>
              </div>
              <svg viewBox="0 0 820 225" className="eko-svg-arc">
                <defs>
                  <linearGradient id="ekoArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#6ABD45" />
                    <stop offset="100%" stopColor="#C9F72D" />
                  </linearGradient>
                </defs>
                {/* Retícula terminal */}
                <line x1="40" y1="145" x2="780" y2="145" stroke="rgba(106,189,69,0.22)" strokeWidth="1" strokeDasharray="4 4" />
                <path d="M 150 145 Q 410 18 670 145" fill="none" stroke="rgba(106,189,69,0.25)" strokeWidth="3" />
                <path d="M 150 145 Q 410 18 670 145" fill="none" stroke="url(#ekoArcGrad)" strokeWidth="4" className="eko-dash-flow" />

                {/* Nodo Europa */}
                <g transform="translate(150,145)">
                  <rect x="-14" y="-14" width="28" height="28" fill="#030A05" stroke="#6ABD45" strokeWidth="2" />
                  <rect x="-6" y="-6" width="12" height="12" fill="#6ABD45" />
                  <text y="42" textAnchor="middle" fill="#EBF1FF" fontSize="22" fontFamily="var(--font-osd), monospace">
                    BERLÍN Y REINO UNIDO
                  </text>
                  <text y="62" textAnchor="middle" fill="#6ABD45" fontSize="13" fontFamily="var(--font-mono), monospace">
                    MERCADO VALIDADO AFUERA
                  </text>
                </g>

                {/* Nodo Centro */}
                <g transform="translate(410,64)">
                  <rect x="-126" y="-18" width="252" height="34" fill="#020804" stroke="#C9F72D" strokeWidth="2" />
                  <text y="5" textAnchor="middle" fill="#C9F72D" fontSize="14" fontFamily="var(--font-mono), monospace">
                    [ CERO EQUIPO IMPORTADO ]
                  </text>
                </g>

                {/* Nodo México */}
                <g transform="translate(670,145)">
                  <rect x="-26" y="-26" width="52" height="52" fill="none" stroke="#C9F72D" strokeWidth="2" className="eko-pulse-box" />
                  <rect x="-14" y="-14" width="28" height="28" fill="#C9F72D" />
                  <text y="44" textAnchor="middle" fill="#C9F72D" fontSize="26" fontFamily="var(--font-osd), monospace">
                    DESARROLLO PROPIO
                  </text>
                  <text y="64" textAnchor="middle" fill="#EBF1FF" fontSize="13" fontFamily="var(--font-mono), monospace">
                    DESARROLLADO POR NOSOTROS · TU TELÉFONO
                  </text>
                </g>
              </svg>
            </div>
          </div>
        )}

        {slide.id === "validacion" && (
          <div className="eko-slide-col">
            <h2 className="eko-section-title">
              VALIDADO EN <span className="eko-lime">HIDALGO Y VALLE DE MÉXICO</span>
            </h2>

            <div className="eko-grid-3">
              <div className="eko-term-card eko-stat-card">
                <div className="eko-win-subbar">
                  <span>DATO_01</span>
                  <span className="eko-coral">PROBLEMA</span>
                </div>
                <div className="eko-stat-num eko-coral">
                  <AnimatedCounter target={80} />
                </div>
                <div className="eko-stat-label">8 DE CADA 10 JÓVENES</div>
                <div className="eko-stat-sub">REVISAN REDES CADA 15 MINUTOS</div>
              </div>
              <div className="eko-term-card eko-bracket-top eko-stat-card">
                <div className="eko-win-subbar">
                  <span>DATO_02</span>
                  <span className="eko-lime">CLARIDAD</span>
                </div>
                <div className="eko-stat-num eko-lime">
                  <AnimatedCounter target={84} />
                </div>
                <div className="eko-stat-label">ENTENDIÓ A LA PRIMERA</div>
                <div className="eko-stat-sub">ENCUESTA ESTRUCTURADA LOCAL</div>
              </div>
              <div className="eko-term-card eko-stat-card">
                <div className="eko-win-subbar">
                  <span>DATO_03</span>
                  <span className="eko-cctv">DEMANDA</span>
                </div>
                <div className="eko-stat-num eko-cctv">
                  <AnimatedCounter target={76} />
                </div>
                <div className="eko-stat-label">ASISTIRÍA A UNA FIESTA ASÍ</div>
                <div className="eko-stat-sub">ALTA ACEPTACIÓN EN JÓVENES</div>
              </div>
            </div>

            <div className="eko-grid-3">
              <div className="eko-term-card eko-pill-card">
                <span className="eko-term-badge">OK</span>
                <div>
                  <div className="eko-mini-tag">BATERÍA · RESUELTO</div>
                  <div className="eko-mini-val">ESTACIÓN DE CARGA EN SEDE</div>
                </div>
              </div>
              <div className="eko-term-card eko-pill-card">
                <span className="eko-term-badge" style={{ borderColor: "#BD9945", color: "#BD9945", background: "#1e190a" }}>...</span>
                <div>
                  <div className="eko-mini-tag" style={{ color: "#BD9945" }}>SIN AUDÍFONOS · EN PROGRESO</div>
                  <div className="eko-mini-val">TRABAJANDO EN SOLUCIÓN EN PUERTA</div>
                </div>
              </div>
              <div className="eko-term-card eko-pill-card">
                <span className="eko-term-badge" style={{ borderColor: "#BD9945", color: "#BD9945", background: "#1e190a" }}>...</span>
                <div>
                  <div className="eko-mini-tag" style={{ color: "#BD9945" }}>SALIR DE LA APLICACIÓN · EN PROGRESO</div>
                  <div className="eko-mini-val">AJUSTANDO REGLAS Y ZONA LIBRE</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {slide.id === "eko-vivo" && (
          <div className="eko-grid-2">
            <div className="eko-term-card eko-bracket-top eko-panel-card">
              <div className="eko-win-subbar" style={{ width: "100%" }}>
                <span>MODO_ENFOQUE.EXE</span>
                <span className={focusPaused ? "eko-coral" : "eko-lime"}>
                  {focusPaused ? "PAUSADO" : "ACTIVO"}
                </span>
              </div>

              <span className={`eko-status-pill ${focusPaused ? "is-coral" : "is-lime"}`}>
                {focusPaused
                  ? "PAUSA AUTOMÁTICA · SALISTE A REDES"
                  : "SINCRONIZADO · PROTOCOLO DE TIEMPO DE RED"}
              </span>

              <div className={`eko-eq-row ${focusPaused ? "is-paused" : ""}`}>
                {[45, 92, 68, 100, 74, 96, 56, 86, 52, 82].map((h, i) => (
                  <span
                    key={i}
                    className="eko-eq-bar"
                    style={{
                      height: `${h}%`,
                      animationDelay: `${i * 0.09}s`,
                      background: i % 3 === 2 ? "#6ABD45" : "#C9F72D",
                    }}
                  />
                ))}
              </div>

              <h3 className="eko-card-title">
                {focusPaused
                  ? "LA MÚSICA SE DETIENE AL INSTANTE"
                  : "AUDIO SINCRONIZADO EN TUS AUDÍFONOS"}
              </h3>
            </div>

            <div className="eko-term-card eko-bracket-top eko-panel-card">
              <div className="eko-win-subbar" style={{ width: "100%" }}>
                <span>RULETA_BENEFICIOS.EXE</span>
                <span className="eko-caution">PREMIOS REALES</span>
              </div>
              <div className="eko-roulette-wrap">
                <div className="eko-roulette-pointer" />
                <div
                  className="eko-roulette-wheel"
                  style={{ transform: `rotate(${rouletteDeg}deg)` }}
                >
                  <span className="eko-r-icon r-top"><AppleEmoji emoji="⚡" size={38} /></span>
                  <span className="eko-r-icon r-right"><AppleEmoji emoji="🍹" size={38} /></span>
                  <span className="eko-r-icon r-bottom"><AppleEmoji emoji="🥃" size={38} /></span>
                  <span className="eko-r-icon r-left"><AppleEmoji emoji="🎟️" size={38} /></span>
                  <div className="eko-roulette-hub">EKO</div>
                </div>
              </div>
              <div className="eko-prize-text">&gt; {activePrize}</div>
            </div>
          </div>
        )}

        {slide.id === "ecosistema" && (
          <div className="eko-slide-col">
            <div className="eko-center-head">
              <span className="eko-kicker">&gt;&gt; APLICACIÓN WEB PROGRESIVA COMPLETA</span>
              <h2 className="eko-section-title">
                TODO EL EVENTO CONECTADO EN <span className="eko-lime">D3KO</span>
              </h2>
            </div>

            <div className="eko-grid-4">
              <div className="eko-term-card eko-bracket-top eko-float-card" style={{ animationDelay: "0s" }}>
                <div className="eko-win-subbar"><span>MOD_01</span><span className="eko-lime">BARRA</span></div>
                <div className="eko-icon-box"><AppleEmoji emoji="⚡" size={40} /></div>
                <h3>BARRA SIN FILA</h3>
                <p>Pedidos con código escaneable directo al lugar 1 y aviso al teléfono.</p>
              </div>
              <div className="eko-term-card eko-float-card" style={{ animationDelay: "0.35s" }}>
                <div className="eko-win-subbar"><span>MOD_02</span><span className="eko-cctv">ACCESO</span></div>
                <div className="eko-icon-box"><AppleEmoji emoji="🎫" size={40} /></div>
                <h3>BOLETOS DIGITALES</h3>
                <p>Accesos con Código de Respuesta Rápida antifraude e invitaciones.</p>
              </div>
              <div className="eko-term-card eko-float-card" style={{ animationDelay: "0.7s" }}>
                <div className="eko-win-subbar"><span>MOD_03</span><span className="eko-caution">SOCIAL</span></div>
                <div className="eko-icon-box"><AppleEmoji emoji="🃏" size={40} /></div>
                <h3>KARTA SOCIAL</h3>
                <p>198 cartas para romper el hielo en mesa sin redes sociales.</p>
              </div>
              <div className="eko-term-card eko-float-card" style={{ animationDelay: "1.05s" }}>
                <div className="eko-win-subbar"><span>MOD_04</span><span className="eko-lime">SISTEMA</span></div>
                <div className="eko-icon-box"><AppleEmoji emoji="🖥️" size={40} /></div>
                <h3>3 ESTILOS Y PRIVACIDAD</h3>
                <p>Terminal, Wii y Aura más protección legal de datos personales.</p>
              </div>
            </div>
          </div>
        )}

        {slide.id === "paquetes" && (
          <div className="eko-slide-col">
            <div className="eko-banner-row">
              <span className="eko-badge-solid">0 PESOS PARA QUIEN ASISTE A LA FIESTA</span>
              <span className="eko-badge-ghost">VENTA DIRECTA A LOCALES Y ORGANIZADORES</span>
            </div>

            <div className="eko-grid-3">
              {VENUE_PACKAGES.map((pkg, idx) => {
                const active = selectedPackage === idx;
                return (
                  <div
                    key={pkg.name}
                    className={`eko-term-card eko-pkg-card ${active ? "is-active eko-bracket-top" : ""}`}
                  >
                    <div>
                      <div className="eko-win-subbar">
                        <span>PLAN_0{idx + 1}</span>
                        <span className={active ? "eko-lime" : "eko-cctv"}>
                          {active ? "SELECCIONADO" : "DISPONIBLE"}
                        </span>
                      </div>
                      <h3 className="eko-pkg-title">{pkg.name}</h3>
                      <div className="eko-pkg-target">{pkg.target}</div>

                      <div className="eko-cap-block">
                        <div className="eko-cap-row">
                          <span>CAPACIDAD SIMULTÁNEA</span>
                          <strong>{pkg.people}</strong>
                        </div>
                        <div className="eko-cap-track">
                          <div className="eko-cap-fill" style={{ width: `${pkg.barPercent}%` }} />
                        </div>
                      </div>

                      <div className="eko-drinks-box">
                        <span>&gt; CATÁLOGO DE BARRA Y FUNCIONES</span>
                        <p>{pkg.drinks}</p>
                      </div>
                    </div>

                    <div className="eko-pkg-price">
                      <strong>{pkg.price}</strong>
                      <span>{pkg.unit}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {slide.id === "internacional" && (
          <div className="eko-slide-col">
            <h2 className="eko-section-title">
              EXPORTACIÓN DIGITAL <span className="eko-lime">SIN ADUANAS FÍSICAS</span>
            </h2>

            <div className="eko-grid-2">
              <div className="eko-term-card eko-intl-card is-no">
                <div className="eko-win-subbar">
                  <span className="eko-coral">DESCARTADO</span>
                  <span>TRANSPORTE FÍSICO</span>
                </div>
                <h3 className="eko-strike">INCOTERMS 2020</h3>
                <p>Diseñados solo para mercancía tangible, fletes, empaques y despacho aduanal.</p>
              </div>

              <div className="eko-term-card eko-bracket-top eko-intl-card is-yes">
                <div className="eko-win-subbar">
                  <span className="eko-lime">MODO 1 · TRANSFRONTERIZO</span>
                  <span>NUBE</span>
                </div>
                <h3>SOFTWARE COMO SERVICIO</h3>
                <p>Acuerdo General sobre el Comercio de Servicios de la Organización Mundial del Comercio.</p>
              </div>
            </div>

            <div className="eko-grid-4">
              <div className="eko-term-card eko-legal-box">
                <strong>[01] ENTREGA EN LA NUBE</strong>
                <span>Activación inmediata de cabina y accesos</span>
              </div>
              <div className="eko-term-card eko-legal-box">
                <strong>[02] ACUERDO DE NIVEL DE SERVICIO</strong>
                <span>Disponibilidad garantizada de 99.5%</span>
              </div>
              <div className="eko-term-card eko-legal-box">
                <strong>[03] PROPIEDAD INTELECTUAL</strong>
                <span>Instituto Mexicano y Organización Mundial</span>
              </div>
              <div className="eko-term-card eko-legal-box">
                <strong>[04] DATOS Y ARBITRAJE</strong>
                <span>Reglamento Europeo y Cámara de Comercio Internacional</span>
              </div>
            </div>
          </div>
        )}

        {slide.id === "cierre" && (
          <div className="eko-slide-col eko-center-col">
            <div className="eko-orb-wrap">
              <span className="eko-orb-pulse" />
              <img src="/logo.svg" alt="D3KO" className="eko-orb-logo" />
            </div>
            <h1 className="eko-hero-title">
              POR UN MOMENTO SIENTES QUE <span className="eko-lime">NO HAY NADA MÁS</span>
              <span className="eko-term-cursor" />
            </h1>
            <p className="eko-close-sub">&gt; DESARROLLADO POR NOSOTROS PARA CUALQUIER PISTA DEL MUNDO · D3KO.VERCEL.APP</p>
          </div>
        )}
      </div>

      <footer className="eko-term-footer">
        <div className="eko-dots">
          {PRESENTATION_SLIDES.map((s, i) => (
            <span key={s.id} className={`eko-dot ${i === safeIndex ? "is-active" : ""}`} />
          ))}
        </div>
        <div className="eko-deck-hint">SYS: OPERATIVE // CONTROLADO EN VIVO DESDE CONTROL MAESTRO</div>
      </footer>
    </section>
  );
}
