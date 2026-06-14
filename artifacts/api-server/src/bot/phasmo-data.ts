export interface GhostEntry {
  name: string;
  clues: string[][];
}

export const GHOST_OPTIONS = [
  "Espíritu",
  "Espectro",
  "Ente",
  "Poltergeist",
  "Banshee",
  "Jinn",
  "Pesadilla",
  "Revenant",
  "Sombra",
  "Demonio",
] as const;

export type GhostName = (typeof GHOST_OPTIONS)[number];

export const GHOST_DATA: GhostEntry[] = [
  {
    name: "Espíritu",
    clues: [
      [
        "Los sensores electromagnéticos alcanzan saturación total en su presencia, incluso antes de que comience a moverse",
        "Quemar incienso en su zona lo detiene temporalmente, pero el efecto dura mucho menos que con otras entidades — aprende a ignorarlo rápido",
        "Deja inscripciones espontáneas en los cuadernos de campo con una frecuencia inusualmente alta comparada con otras presencias",
      ],
      [
        "Responde a los dispositivos de comunicación de voz incluso cuando su nivel de actividad parece mínimo",
        "A diferencia de entidades más agresivas, sus períodos de caza son predecibles y regulares; el incienso los interrumpe, aunque brevemente",
        "Las lecturas de campo magnético de nivel cinco preceden siempre a sus manifestaciones, sin excepción",
      ],
      [
        "Sus mensajes escritos aparecen en lugares inesperados; parece comunicarse más por escritura que por voz",
        "Durante la caza se mueve a velocidad constante y sin variaciones — ni acelera al verte ni se detiene al perderte de vista",
        "El campo electromagnético se dispara al máximo justo antes de que apague las luces por primera vez",
      ],
    ],
  },
  {
    name: "Espectro",
    clues: [
      [
        "Nunca deja rastros sobre superficies de sal cristalina — puede cruzarlas sin interactuar con ellas en absoluto",
        "Es capaz de teletransportarse directamente a la posición de un investigador durante la caza en lugar de perseguirlo desde su zona habitual",
        "Los sensores de silueta infrarroja detectan su forma aunque sus pasos no activen ningún sensor de presión en el suelo",
      ],
      [
        "Los picos electromagnéticos de nivel máximo acompañan sus apariciones, pero jamás encontrarás sus huellas en sal esparcida en el suelo",
        "Durante la caza puede aparecer repentinamente frente a su objetivo sin haber recorrido la distancia entre ambos",
        "Su velocidad de persecución es estándar, pero la capacidad de reposicionarse hace que sea extremadamente difícil de evadir",
      ],
      [
        "Las proyecciones de luz infrarroja capturan su silueta de forma fugaz — aparece y desaparece sin dejar rastro físico",
        "Cuando está presente, la sal en el suelo permanece intacta independientemente de cuántas veces la cruce",
        "Puede manifestarse a gran distancia de su zona habitual si localiza a un investigador aislado",
      ],
    ],
  },
  {
    name: "Ente",
    clues: [
      [
        "Al ser capturado por una cámara, su forma se disuelve momentáneamente — la fotografía lo hace invisible durante unos segundos",
        "Su sola presencia visible drena la cordura de los investigadores más rápido de lo habitual; solo con verlo basta para deteriorar el estado mental",
        "Las proyecciones infrarrojas tridimensionales revelan su silueta, pero desaparece al instante si detecta que una cámara lo enfoca",
      ],
      [
        "Huellas visibles bajo luz ultravioleta confirman que estuvo físicamente presente, aunque su forma se disuelva ante la fotografía",
        "Durante la caza su silueta parpadea con mayor frecuencia que otras entidades — algunos investigadores confunden esto con fallos del equipo",
        "La pérdida de cordura es acelerada en habitaciones donde acaba de manifestarse, incluso si ya no está visible",
      ],
      [
        "Los dispositivos de voz espiritual registran sus respuestas con regularidad; no teme comunicarse",
        "Si logras fotografiarlo durante la caza, desaparecerá brevemente — esto no lo detiene, solo interrumpe su rastro visual",
        "Bajo irradiación ultravioleta se revelan sus huellas en superficies que parecían intactas",
      ],
    ],
  },
  {
    name: "Poltergeist",
    clues: [
      [
        "Durante la caza lanza múltiples objetos en distintas direcciones simultáneamente, capaz de desestabilizar a todo el equipo a la vez",
        "Cuando la actividad paranormal aumenta, los objetos de la habitación se desplazan en trayectorias imposibles y con fuerza desproporcionada",
        "La radio espiritual capta su voz mientras los objetos del entorno ya están en el aire",
      ],
      [
        "Sus huellas bajo espectro ultravioleta aparecen en múltiples superficies después de cada episodio cinético masivo",
        "Puede lanzar objetos en rachas tan intensas que la cordura de los investigadores cae rápidamente solo por presenciarlas",
        "Rara vez escribe en los cuadernos de campo — prefiere comunicarse tirando cosas",
      ],
      [
        "La modulación de radio detecta su presencia incluso entre el caos de objetos voladores",
        "En habitaciones con muchos objetos, su actividad es notablemente más violenta y frecuente",
        "Durante la caza, los proyectiles que lanza pueden golpear a investigadores que creen estar a salvo detrás de puertas cerradas",
      ],
    ],
  },
  {
    name: "Banshee",
    clues: [
      [
        "Elige a un único investigador como objetivo y concentra toda su actividad en esa persona, ignorando al resto del equipo",
        "Un micrófono parabólico puede captar su aullido característico — un sonido que no corresponde a ninguna otra entidad conocida",
        "Las partículas de baja emisión orbitan su punto de manifestación, visibles en cámaras de visión nocturna",
      ],
      [
        "Durante la caza persigue exclusivamente a su objetivo designado; si ese investigador abandona el edificio, puede cambiar de blanco",
        "Sus huellas bajo luz ultravioleta son inconfundibles y aparecen con mayor densidad en la ruta hacia su objetivo",
        "El sensor de silueta infrarroja la captura en modo de acecho casi siempre alrededor de la misma persona",
      ],
      [
        "Si su objetivo designado muere o escapa, el comportamiento se vuelve errático y puede atacar a cualquiera temporalmente",
        "Partículas flotantes de baja luminosidad acompañan sus manifestaciones en el espectro nocturno",
        "La frecuencia de sus cazas es más baja que otras entidades, pero la velocidad al perseguir a su objetivo elegido es superior a la media",
      ],
    ],
  },
  {
    name: "Jinn",
    clues: [
      [
        "Nunca apaga el suministro eléctrico por sí mismo — necesita que la corriente esté activa para manifestarse a plena potencia",
        "Con el circuito eléctrico operativo puede drenar la cordura de investigadores a distancia sin necesidad de acercarse",
        "Las lecturas electromagnéticas alcanzan el nivel máximo registrable únicamente cuando el suministro de energía permanece activo",
      ],
      [
        "Durante la caza con la electricidad encendida alcanza una velocidad de desplazamiento superior a casi cualquier otra entidad",
        "Sus huellas bajo luz ultravioleta confirman un ser que interactúa físicamente con el entorno, especialmente cerca de fuentes de energía",
        "La caída de temperatura es severa y sostenida mientras haya corriente activa — cortar la luz lo debilita notablemente",
      ],
      [
        "Si apagas el suministro eléctrico, su velocidad de caza se reduce de forma significativa y su actividad general disminuye",
        "El campo electromagnético se satura al máximo en zonas con aparatos eléctricos encendidos",
        "La temperatura cae a niveles de congelación cuando está presente, pero solo si el circuito local permanece operativo",
      ],
    ],
  },
  {
    name: "Pesadilla",
    clues: [
      [
        "Apaga las luces de forma activa y deliberada — la oscuridad incrementa su agresividad y umbrales de caza",
        "En habitaciones completamente a oscuras puede iniciar la caza con niveles de cordura mucho más elevados de lo habitual",
        "Las cámaras de visión nocturna capturan partículas orbitales de baja luminosidad únicamente en zonas sin luz artificial",
      ],
      [
        "La radio espiritual detecta sus respuestas con más consistencia cuando todas las luces del área están apagadas",
        "En entornos iluminados su actividad se reduce drásticamente; encender luces es la mejor defensa contra ella",
        "Sus inscripciones en cuadernos de campo aparecen preferentemente en cuartos sumidos en penumbra total",
      ],
      [
        "Durante la caza en oscuridad completa se mueve más rápido y con mayor precisión para localizar a sus objetivos",
        "Dispositivos de voz espiritual registran respuestas más claras y frecuentes cuando el ambiente está a oscuras",
        "Puede iniciar múltiples cazas consecutivas en zonas sin iluminación antes de que el equipo tenga tiempo de reaccionar",
      ],
    ],
  },
  {
    name: "Revenant",
    clues: [
      [
        "En estado de reposo se desplaza a una velocidad extremadamente lenta — casi parece detenido entre manifestaciones",
        "En el momento en que detecta a un investigador durante la caza, su velocidad se dispara hasta ser una de las más altas registradas",
        "Las partículas de baja emisión de luz orbitan su posición incluso cuando el ambiente parece completamente inerte",
      ],
      [
        "Si logras ocultarte correctamente durante la caza, volverá a su ritmo lento inmediatamente — la diferencia de velocidad es abismal",
        "Deja marcas en los cuadernos de campo en estado pasivo; en estado activo, la temperatura en la zona cae de forma abrupta",
        "La clave para sobrevivir es el escondite perfecto — si te ve aunque sea un instante, la persecución será casi imposible de evadir",
      ],
      [
        "La temperatura desciende de forma dramática en el preciso momento en que cambia de estado pasivo a caza activa",
        "Las partículas infrarrojas delatan su posición en reposo aunque esté completamente inmóvil",
        "A diferencia de otras entidades, su velocidad en caza no varía con el tiempo — desde el primer instante va a máxima potencia",
      ],
    ],
  },
  {
    name: "Sombra",
    clues: [
      [
        "Rehúye activamente la presencia de múltiples investigadores en la misma zona — no iniciará la caza si hay más de uno cerca",
        "El campo electromagnético se satura cuando está presente, pero la entidad permanece completamente pasiva si hay testigos",
        "Solo ataca cuando un investigador se encuentra completamente solo; con compañía, permanece oculta e inactiva",
      ],
      [
        "La temperatura desciende a niveles letales en su zona, pero no responde a los dispositivos de comunicación de voz si hay más de una persona",
        "Sus inscripciones en cuadernos de campo son raras pero inequívocas — solo escribe cuando nadie más está presente en la habitación",
        "Puede iniciar la caza con niveles de cordura muy bajos — es de las entidades con el umbral de ataque más reducido",
      ],
      [
        "El descenso térmico es sostenido e intenso en su zona de influencia, independientemente del número de investigadores presentes",
        "Nunca actúa con la misma intensidad cuando hay compañía — dividirse es el mayor error que puede cometer el equipo",
        "Las lecturas electromagnéticas máximas indican su presencia, pero su reluctancia a manifestarse en grupo la hace difícil de confirmar",
      ],
    ],
  },
  {
    name: "Demonio",
    clues: [
      [
        "Puede iniciar la caza a cualquier nivel de cordura — no respeta ningún umbral mínimo como otras entidades",
        "El intervalo entre cazas consecutivas es el más corto documentado; apenas termina una antes de iniciar la siguiente",
        "La crucifija retrasa pero nunca elimina sus ciclos de ataque — su agresividad supera cualquier medida de protección estándar",
      ],
      [
        "Las huellas bajo luz ultravioleta aparecen en abundancia antes de cada período de caza — las deja sin ningún tipo de cautela",
        "La temperatura cae de forma constante y severa incluso entre períodos de caza, sin dar tregua al equipo",
        "Es la entidad más peligrosa documentada: su frecuencia de ataque y su capacidad de ignorar la cordura lo hacen impredecible",
      ],
      [
        "Los cuadernos de campo se llenan de inscripciones densas en su presencia — parece querer comunicar su naturaleza antes de atacar",
        "A diferencia de otras entidades, no necesita que la cordura del equipo baje para volverse agresivo; la agresividad es su estado natural",
        "Durante la caza se mueve a velocidad estándar, pero la frecuencia con la que inicia nuevas cazas lo convierte en el más letal",
      ],
    ],
  },
];
