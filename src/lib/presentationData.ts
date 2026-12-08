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
    category: "Origen Internacional y Desarrollo Propio",
    timeRange: "0:50 – 1:25",
    title: "1. Mercado Validado Afuera, Desarrollado por Nosotros",
    script:
      "Eso que acaban de ver es EKO, uno de los módulos integrados dentro de nuestra aplicación D3KO, bajo nuestra campaña: 'Por un momento sientes que no hay nada más'.\n\nPartimos de un mercado ya validado en el extranjero: tomamos los clubes sin pantallas de Berlín y las fiestas silenciosas del Reino Unido, y en vez de importar fundas magnéticas o rentar audífonos de radiofrecuencia carísimos, lo desarrollamos completamente nosotros para funcionar con el teléfono y los audífonos de cada asistente.",
  },
  {
    id: "validacion",
    shortLabel: "2. Validación",
    category: "Investigación de Mercados y Grupo de Enfoque",
    timeRange: "1:25 – 2:05",
    title: "2. Datos de Campo y Grupo de Enfoque",
    script:
      "Comprobamos en campo que 8 de cada 10 jóvenes revisan redes sociales cada 15 minutos en una fiesta. En nuestra encuesta de 25 personas, el 84% entendió la mecánica a la primera y el 76% aseguró que asistiría.\n\nAdemás, el grupo de enfoque en Tizayuca confirmó que no existe nada igual en la zona y nos marcó 3 retos clave: el de la batería ya quedó resuelto con estación de carga en sede, y actualmente estamos trabajando en resolver los otros 2: asistentes que lleguen sin audífonos y la salida de la aplicación.",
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
    category: "Plataforma Completa Desarrollada por Nosotros",
    timeRange: "2:55 – 3:35",
    title: "4. Más allá de EKO: toda la aplicación D3KO",
    script:
      "EKO es solo un módulo más dentro de toda nuestra aplicación web progresiva D3KO:\n• Barra con Código de Respuesta Rápida: al usar tu premio de EKO, tu bebida sube al lugar 1 sin fila y te avisa cuando está lista.\n• Boletos digitales con acceso escaneable antifraude.\n• Karta: un juego social integrado de 198 cartas para convivir en mesa sin pantallas.\n• 3 estilos visuales probados en campo —Terminal, Wii y Aura— junto con privacidad bajo la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.",
  },
  {
    id: "paquetes",
    shortLabel: "5. Paquetes y Barra",
    category: "Modelo para Locales y Organizadores",
    timeRange: "3:35 – 4:15",
    title: "5. 0 Pesos para el Público · 3 Paquetes a Locales",
    script:
      "Nuestro modelo de negocio se vende directamente a bares, foros y organizadores de eventos; para las personas que van a la fiesta cuesta 0 pesos.\n\nManejamos 3 paquetes escalables según la capacidad de personas y el catálogo de barra:\n• Principal: hasta 150 personas, 2 productos en venta en barra y sin juego de cartas, por $3,000 pesos mexicanos.\n• Profesional: hasta 500 personas, 10 productos en venta en barra e incluye el juego de cartas Karta, por $7,000 pesos mexicanos.\n• Festival: más de 1,000 personas, menú de barra ilimitado con activaciones de bebidas, juego de cartas Karta y soporte dedicado, por $14,000 pesos mexicanos.",
  },
  {
    id: "internacional",
    shortLabel: "6. Exportación",
    category: "Comercio Internacional de Servicios Digitales",
    timeRange: "4:15 – 4:50",
    title: "6. Sin Incoterms 2020: Contrato en la Nube",
    script:
      "Para llevar D3KO y EKO a otros países, los Incoterms 2020 no aplican, porque regulan mercancías físicas, fletes y aduanas, y nosotros no exportamos equipo físico.\n\nAl ser Software como Servicio, exportamos bajo el Modo 1 de Suministro Transfronterizo del Acuerdo General sobre el Comercio de Servicios de la Organización Mundial del Comercio. Sustituimos los Incoterms por un Contrato Internacional de Licencia y un Acuerdo de Nivel de Servicio con disponibilidad de 99.5%, respaldo de propiedad intelectual ante el Instituto Mexicano de la Propiedad Industrial y la Organización Mundial de la Propiedad Intelectual, protección de datos bajo la ley mexicana y el Reglamento General de Protección de Datos, y arbitraje de la Cámara de Comercio Internacional.",
  },
  {
    id: "cierre",
    shortLabel: "7. Cierre",
    category: "Campaña Oficial",
    timeRange: "4:50 – 5:00",
    title: "7. Cierre de Campaña",
    script:
      "Tomamos un modelo validado en Europa, eliminamos el costo del equipo físico y lo desarrollamos completamente nosotros listo para cualquier local del mundo. Porque con EKO, por un momento sientes que no hay nada más. Muchas gracias.",
  },
];

export const VENUE_PACKAGES = [
  {
    name: "Paquete Principal",
    target: "Bares y fiestas privadas",
    people: "Hasta 150 personas",
    barPercent: 28,
    drinks: "2 productos en venta en barra · Sin juego de cartas",
    price: "$3,000",
    unit: "pesos mexicanos / evento",
  },
  {
    name: "Paquete Profesional",
    target: "Foros y centros nocturnos",
    people: "Hasta 500 personas",
    barPercent: 62,
    drinks: "10 productos en venta en barra · Incluye juego de cartas Karta",
    price: "$7,000",
    unit: "pesos mexicanos / evento",
  },
  {
    name: "Paquete Festival",
    target: "Eventos masivos y marcas",
    people: "1,000+ personas",
    barPercent: 100,
    drinks: "Menú de barra ilimitado · Juego de cartas Karta y soporte dedicado",
    price: "$14,000",
    unit: "pesos mexicanos / evento",
  },
];
