"use client";

import { useEffect, useState } from "react";
import { PRESENTATION_SLIDES, VENUE_PACKAGES } from "@/lib/presentationData";

interface PresentationDeckProps {
  visible: boolean;
  slideIndex: number;
  focusPaused: boolean;
  selectedPackage: number;
  rouletteSpin: number;
}

const PRIZES = [
  "Trago sin fila",
  "Bebida de cortesía",
  "Shot de regalo",
  "Descuento en barra",
];

function AnimatedCounter({ target, suffix = "%" }: { target: number; suffix?: string }) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    setVal(0);
    let cur = 0;
    const step = Math.max(1, Math.ceil(target / 24));
    const iv = window.setInterval(() => {
      cur += step;
      if (cur >= target) {
        cur = target;
        window.clearInterval(iv);
      }
      setVal(cur);
    }, 24);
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
      <div className="eko-deck-grid" />

      <header className="eko-deck-header">
        <div className="eko-deck-brand">
          <span className="eko-pill-lime">D3KO · EKO</span>
          <span className="eko-deck-cat">{slide.category}</span>
        </div>
        <div className="eko-deck-counter">
          {String(safeIndex + 1).padStart(2, "0")} / {String(PRESENTATION_SLIDES.length).padStart(2, "0")}
        </div>
      </header>

      <div key={slide.id} className="eko-deck-body eko-slide-enter">
        {slide.id === "glocalizacion" && (
          <div className="eko-slide-col">
            <div className="eko-center-head">
              <span className="eko-kicker">Campaña Oficial</span>
              <h1 className="eko-hero-title">
                Por un momento sientes que <span className="eko-lime">no hay nada más</span>
              </h1>
            </div>

            <div className="eko-motion-box">
              <svg viewBox="0 0 820 240" className="eko-svg-arc">
                <defs>
                  <linearGradient id="ekoArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#c9f2e3" />
                    <stop offset="100%" stopColor="#c9f72d" />
                  </linearGradient>
                </defs>
                <path d="M 150 155 Q 410 18 670 145" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="3" />
                <path d="M 150 155 Q 410 18 670 145" fill="none" stroke="url(#ekoArcGrad)" strokeWidth="4.5" className="eko-dash-flow" />

                <g transform="translate(150,155)">
                  <circle r="34" fill="rgba(201,242,227,0.12)" />
                  <circle r="11" fill="#c9f2e3" />
                  <text y="56" textAnchor="middle" fill="#f3f6fb" fontSize="18" fontWeight="800">
                    Berlín y Reino Unido
                  </text>
                  <text y="76" textAnchor="middle" fill="#8a94a6" fontSize="13">
                    Mercado validado afuera
                  </text>
                </g>

                <g transform="translate(410,68)">
                  <rect x="-105" y="-20" width="210" height="36" rx="18" fill="#151c27" stroke="#c9f72d" strokeOpacity="0.55" />
                  <text y="4" textAnchor="middle" fill="#c9f72d" fontSize="13" fontWeight="800">
                    CERO EQUIPO IMPORTADO
                  </text>
                </g>

                <g transform="translate(670,145)">
                  <circle r="38" fill="rgba(201,247,45,0.16)" className="eko-pulse-ring" />
                  <circle r="14" fill="#c9f72d" />
                  <text y="58" textAnchor="middle" fill="#c9f72d" fontSize="22" fontWeight="900">
                    MÉXICO
                  </text>
                  <text y="78" textAnchor="middle" fill="#f3f6fb" fontSize="13">
                    Hecho aquí · Tu teléfono
                  </text>
                </g>
              </svg>
            </div>
          </div>
        )}

        {slide.id === "validacion" && (
          <div className="eko-slide-col">
            <h2 className="eko-section-title">
              Validado en <span className="eko-lime">Hidalgo y Valle de México</span>
            </h2>

            <div className="eko-grid-3">
              <div className="eko-stat-card">
                <div className="eko-stat-num eko-coral">
                  <AnimatedCounter target={80} />
                </div>
                <div className="eko-stat-label">8 de cada 10 jóvenes</div>
                <div className="eko-stat-sub">Revisan redes cada 15 minutos</div>
              </div>
              <div className="eko-stat-card eko-stat-highlight">
                <div className="eko-stat-num eko-lime">
                  <AnimatedCounter target={84} />
                </div>
                <div className="eko-stat-label">Entendió a la primera</div>
                <div className="eko-stat-sub">Encuesta estructurada local</div>
              </div>
              <div className="eko-stat-card">
                <div className="eko-stat-num eko-mint">
                  <AnimatedCounter target={76} />
                </div>
                <div className="eko-stat-label">Asistiría a una fiesta así</div>
                <div className="eko-stat-sub">Alta aceptación en jóvenes</div>
              </div>
            </div>

            <div className="eko-grid-3">
              <div className="eko-pill-card">
                <span className="eko-emoji-lg">🔋</span>
                <div>
                  <div className="eko-mini-tag">Batería</div>
                  <div className="eko-mini-val">Estación de carga en sede</div>
                </div>
              </div>
              <div className="eko-pill-card">
                <span className="eko-emoji-lg">🎧</span>
                <div>
                  <div className="eko-mini-tag">Sin audífonos</div>
                  <div className="eko-mini-val">Venta en puerta a 35 pesos</div>
                </div>
              </div>
              <div className="eko-pill-card">
                <span className="eko-emoji-lg">🚪</span>
                <div>
                  <div className="eko-mini-tag">Salir de la aplicación</div>
                  <div className="eko-mini-val">Zona Libre y regreso en 1 clic</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {slide.id === "eko-vivo" && (
          <div className="eko-grid-2">
            <div className="eko-panel-card">
              <span className={`eko-status-pill ${focusPaused ? "is-coral" : "is-lime"}`}>
                {focusPaused
                  ? "Pausa automática · Saliste a redes"
                  : "Modo Enfoque · Protocolo de Tiempo de Red"}
              </span>

              <div className={`eko-eq-row ${focusPaused ? "is-paused" : ""}`}>
                {[45, 92, 68, 100, 74, 96, 56, 86, 52].map((h, i) => (
                  <span
                    key={i}
                    className="eko-eq-bar"
                    style={{
                      height: `${h}%`,
                      animationDelay: `${i * 0.1}s`,
                      background: i % 3 === 2 ? "#c9f2e3" : "#c9f72d",
                    }}
                  />
                ))}
              </div>

              <h3 className="eko-card-title">
                {focusPaused ? "La música se detiene al instante" : "Audio sincronizado en tus audífonos"}
              </h3>
            </div>

            <div className="eko-panel-card eko-panel-lime">
              <span className="eko-kicker">Recompensa por vivir el momento</span>
              <div className="eko-roulette-wrap">
                <div className="eko-roulette-pointer" />
                <div
                  className="eko-roulette-wheel"
                  style={{ transform: `rotate(${rouletteDeg}deg)` }}
                >
                  <span className="eko-r-icon r-top">⚡</span>
                  <span className="eko-r-icon r-right">🍹</span>
                  <span className="eko-r-icon r-bottom">🥃</span>
                  <span className="eko-r-icon r-left">🎟️</span>
                  <div className="eko-roulette-hub">EKO</div>
                </div>
              </div>
              <div className="eko-prize-text">{activePrize}</div>
            </div>
          </div>
        )}

        {slide.id === "ecosistema" && (
          <div className="eko-slide-col">
            <div className="eko-center-head">
              <span className="eko-kicker">Aplicación Web Progresiva Completa</span>
              <h2 className="eko-section-title">
                Todo el evento conectado en <span className="eko-lime">D3KO</span>
              </h2>
            </div>

            <div className="eko-grid-4">
              <div className="eko-float-card eko-border-lime" style={{ animationDelay: "0s" }}>
                <div className="eko-icon-box">⚡</div>
                <h3>Barra Sin Fila</h3>
                <p>Pedidos con código escaneable directo al lugar uno y aviso al teléfono.</p>
              </div>
              <div className="eko-float-card" style={{ animationDelay: "0.35s" }}>
                <div className="eko-icon-box">🎫</div>
                <h3>Boletos Digitales</h3>
                <p>Accesos con Código de Respuesta Rápida antifraude e invitaciones.</p>
              </div>
              <div className="eko-float-card" style={{ animationDelay: "0.7s" }}>
                <div className="eko-icon-box">🃏</div>
                <h3>Karta Social</h3>
                <p>Ciento noventa y ocho cartas para romper el hielo en mesa sin redes.</p>
              </div>
              <div className="eko-float-card" style={{ animationDelay: "1.05s" }}>
                <div className="eko-icon-box">🎨</div>
                <h3>Tres Estilos y Privacidad</h3>
                <p>Terminal, Wii y Aura más protección legal de datos personales.</p>
              </div>
            </div>
          </div>
        )}

        {slide.id === "paquetes" && (
          <div className="eko-slide-col">
            <div className="eko-banner-row">
              <span className="eko-badge-solid">0 pesos para quien asiste a la fiesta</span>
              <span className="eko-badge-ghost">Venta directa a locales y organizadores</span>
            </div>

            <div className="eko-grid-3">
              {VENUE_PACKAGES.map((pkg, idx) => {
                const active = selectedPackage === idx;
                return (
                  <div
                    key={pkg.name}
                    className={`eko-pkg-card ${active ? "is-active" : ""}`}
                  >
                    <div>
                      <div className="eko-pkg-head">
                        <h3>{pkg.name}</h3>
                        {active && <span className="eko-pkg-tag">Destacado</span>}
                      </div>
                      <div className="eko-pkg-target">{pkg.target}</div>

                      <div className="eko-cap-block">
                        <div className="eko-cap-row">
                          <span>Capacidad simultánea</span>
                          <strong>{pkg.people}</strong>
                        </div>
                        <div className="eko-cap-track">
                          <div className="eko-cap-fill" style={{ width: `${pkg.barPercent}%` }} />
                        </div>
                      </div>

                      <div className="eko-drinks-box">
                        <span>Dinámica de tragos</span>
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
              Exportación Digital <span className="eko-lime">sin Aduanas Físicas</span>
            </h2>

            <div className="eko-grid-2">
              <div className="eko-intl-card is-no">
                <div className="eko-intl-top">
                  <span className="eko-coral">No aplica a nuestra aplicación</span>
                  <span>🚢</span>
                </div>
                <h3 className="eko-strike">Incoterms 2020</h3>
                <p>Diseñados solo para mercancía tangible, fletes, empaques y despacho aduanal.</p>
              </div>

              <div className="eko-intl-card is-yes">
                <div className="eko-intl-top">
                  <span className="eko-lime">Modo Uno · Suministro Transfronterizo</span>
                  <span>☁️</span>
                </div>
                <h3>Software como Servicio</h3>
                <p>Acuerdo General sobre el Comercio de Servicios de la Organización Mundial del Comercio.</p>
              </div>
            </div>

            <div className="eko-grid-4">
              <div className="eko-legal-box">
                <strong>Entrega en la nube</strong>
                <span>Activación inmediata de cabina y accesos</span>
              </div>
              <div className="eko-legal-box">
                <strong>Acuerdo de Nivel de Servicio</strong>
                <span>Disponibilidad garantizada de 99.5 por ciento</span>
              </div>
              <div className="eko-legal-box">
                <strong>Propiedad Intelectual</strong>
                <span>Instituto Mexicano y Organización Mundial</span>
              </div>
              <div className="eko-legal-box">
                <strong>Datos y Arbitraje</strong>
                <span>Reglamento Europeo y Cámara de Comercio Internacional</span>
              </div>
            </div>
          </div>
        )}

        {slide.id === "cierre" && (
          <div className="eko-slide-col eko-center-col">
            <div className="eko-orb-wrap">
              <span className="eko-orb-pulse" />
              <div className="eko-orb-core">EKO</div>
            </div>
            <h1 className="eko-hero-title">
              Por un momento sientes que <span className="eko-lime">no hay nada más</span>
            </h1>
            <p className="eko-close-sub">De México para cualquier pista del mundo · d3ko.vercel.app</p>
          </div>
        )}
      </div>

      <footer className="eko-deck-footer">
        <div className="eko-dots">
          {PRESENTATION_SLIDES.map((s, i) => (
            <span key={s.id} className={`eko-dot ${i === safeIndex ? "is-active" : ""}`} />
          ))}
        </div>
        <div className="eko-deck-hint">Controlado en vivo desde Control Maestro</div>
      </footer>
    </section>
  );
}
