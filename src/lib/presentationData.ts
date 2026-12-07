export interface SlideCue {
  id:
    | "glocalizacion"
    | "validacion"
    | "eko-vivo"
    | "ecosistema"
    | "paquetes"
    | "internacional"
    | "cierre";
  shortLabel: string;
  category: string;
  timeRange: string;
  title: string;
  script: string;
}

export const COMMERCIAL_CUE = {
  timeRange: "0:00 – 0:50",
  title: "0. Comercial en Televisor",
  script:
    "Buenos días. Antes de explicarles el proyecto, vean y escuchen esto.\n\n[Reproducir el comercial de 45 segundos en el televisor. Al terminar la frase 'porque con EKO, la música vive dentro de ti', presiona Expandir a Diapositivas.]",
};

export const PRESENTATION_SLIDES: SlideCue[] = [
  {
    id: "glocalizacion",
    shortLabel: "1. Glocalización",
    category: "Origen Internacional y Adaptación en México",
    timeRange: "0:50 – 1:25",
    title: "1. De Europa a México",
    script:
      "Eso que acaban de ver es EKO, el módulo principal de nuestra aplicación D3KO, bajo nuestra campaña: 'Por un momento sientes que no hay nada más'.\n\nPartimos de un mercado ya validado en el extranjero: tomamos los clubes sin pantallas de Berlín y las fiestas silenciosas del Reino Unido, y los adaptamos aquí en México. En vez de importar fundas magnéticas o rentar audífonos de radiofrecuencia carísimos, lo desarrollamos completamente desde México para funcionar con el teléfono y los audífonos de cada asistente.",
  },
  {
    id: "validacion",
    shortLabel: "2. Validación",
    category: "Investigación de Mercados en México",
    timeRange: "1:25 – 2:05",
    title: "2. Datos y Grupo de Enfoque",
    script:
      "Comprobamos en campo que ocho de cada diez jóvenes revisan redes sociales cada quince minutos en una fiesta. En nuestra encuesta en Hidalgo y el Valle de México, ochenta y cuatro por ciento entendió la mecánica a la primera y setenta y seis por ciento aseguró que asistiría.\n\nAdemás, el grupo de enfoque en Tizayuca confirmó que no existe nada igual en la zona y nos dejó tres retos ya resueltos: estación de carga para la batería, venta económica de audífonos en puerta a treinta y cinco pesos mexicanos, y Zona Libre sin castigo si alguien necesita salir de la aplicación.",
  },
  {
    id: "eko-vivo",
    shortLabel: "3. EKO en acción",
    category: "Experiencia en Pista y Modo Enfoque",
    timeRange: "2:05 – 2:55",
    title: "3. Protocolo de Tiempo de Red y Ruleta",
    script:
      "Así funciona EKO en vivo sin descargar nada de tiendas: la cabina de música transmite con sincronización por Protocolo de Tiempo de Red y ajuste de retraso para audífonos inalámbricos.\n\nSi el asistente abre redes sociales, el Modo Enfoque pausa la música al instante. Si se queda bailando, acumula tiempo y gira nuestra ruleta interactiva para ganar descuentos, tragos de cortesía o pases sin fila directo en la barra.",
  },
  {
    id: "ecosistema",
    shortLabel: "4. Ecosistema D3KO",
    category: "Plataforma Completa Hecha en México",
    timeRange: "2:55 – 3:35",
    title: "4. Más allá de EKO: D3KO",
    script:
      "EKO no trabaja solo; vive dentro de toda la aplicación web progresiva D3KO:\n• Barra con Código de Respuesta Rápida: al usar tu premio de EKO, tu bebida sube al primer lugar sin fila y te avisa cuando está lista.\n• Boletos digitales con acceso escaneable antifraude.\n• Karta: un juego social integrado de ciento noventa y ocho cartas para convivir en mesa sin pantallas.\n• Tres estilos visuales probados en campo —Terminal, Wii y Aura— junto con privacidad bajo la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.",
  },
  {
    id: "paquetes",
    shortLabel: "5. Paquetes y Barra",
    category: "Modelo para Locales y Organizadores",
    timeRange: "3:35 – 4:15",
    title: "5. Gratis para el Público · Paquetes a Locales",
    script:
      "Nuestro modelo de negocio se vende directamente a bares, foros y organizadores de eventos; para las personas que van a la fiesta no les cuesta absolutamente nada.\n\nManejamos tres paquetes escalables según la capacidad simultánea y las dinámicas de bebidas en barra:\n• Básico: hasta ciento cincuenta personas con ruleta de descuentos y tragos sin fila, en dos mil pesos mexicanos.\n• Profesional: hasta quinientas personas con paquete de bebidas promocionales —shots, dos por uno y prioridad en barra— más identidad visual del local, en cuatro mil quinientos pesos mexicanos.\n• Festival: más de mil personas con activaciones de tragos patrocinados, boletaje digital y soporte dedicado, en ocho mil quinientos pesos mexicanos.",
  },
  {
    id: "internacional",
    shortLabel: "6. Exportación",
    category: "Comercio Internacional de Servicios Digitales",
    timeRange: "4:15 – 4:50",
    title: "6. Sin Incoterms 2020: Contrato en la Nube",
    script:
      "Para llevar D3KO y EKO a otros países desde México, los Incoterms dos mil veinte no aplican, porque regulan mercancías físicas, fletes y aduanas, y nosotros no exportamos equipo físico.\n\nAl ser Software como Servicio, exportamos bajo el Modo Uno de Suministro Transfronterizo del Acuerdo General sobre el Comercio de Servicios de la Organización Mundial del Comercio. Sustituimos los Incoterms por un Contrato Internacional de Licencia y un Acuerdo de Nivel de Servicio con disponibilidad del noventa y nueve punto cinco por ciento, respaldo de propiedad intelectual ante el Instituto Mexicano de la Propiedad Industrial y la Organización Mundial de la Propiedad Intelectual, protección de datos bajo la ley mexicana y el Reglamento General de Protección de Datos, y arbitraje de la Cámara de Comercio Internacional.",
  },
  {
    id: "cierre",
    shortLabel: "7. Cierre",
    category: "Campaña Oficial",
    timeRange: "4:50 – 5:00",
    title: "7. Cierre de Campaña",
    script:
      "Tomamos un modelo validado en Europa, eliminamos el costo del equipo físico y lo construimos en México listo para cualquier local del mundo. Porque con EKO, por un momento sientes que no hay nada más. Muchas gracias.",
  },
];

export const VENUE_PACKAGES = [
  {
    name: "Paquete Básico",
    target: "Bares y fiestas privadas",
    people: "Hasta 150 personas",
    barPercent: 30,
    drinks: "Ruleta con descuentos y tragos sin fila en barra",
    price: "$2,000",
    unit: "pesos mexicanos / evento",
  },
  {
    name: "Paquete Profesional",
    target: "Foros y centros nocturnos",
    people: "Hasta 500 personas",
    barPercent: 65,
    drinks: "Bebidas promocionales (shots, dos por uno y prioridad en barra) + estilo del local",
    price: "$4,500",
    unit: "pesos mexicanos / evento",
  },
  {
    name: "Paquete Festival",
    target: "Eventos masivos y marcas",
    people: "Más de 1,000 personas",
    barPercent: 100,
    drinks: "Activaciones de tragos patrocinados, boletos digitales, Karta y soporte dedicado",
    price: "$8,500",
    unit: "pesos mexicanos / evento",
  },
];
