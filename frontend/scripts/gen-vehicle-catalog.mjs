/**
 * Genera src/data/vehicleCatalog.json (marca -> modelli) dal database offline @meterapp/vehicle-db.
 *
 *   npm run gen:vehicles
 *
 * Il pacchetto pesa circa 11 MB e contiene anche allestimenti, sigle di omologazione e camper: qui si
 * tengono solo marca e modello delle auto e dei furgoni diffusi in Europa. Va rilanciato solo dopo un
 * aggiornamento del pacchetto; il file generato è versionato, quindi la build non ne dipende.
 */
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const pkgDir = dirname(require.resolve('@meterapp/vehicle-db/package.json'))
// La popolarità dei modelli non è esposta per marca dall'API pubblica: si legge il file dati del pacchetto.
const db = require(join(pkgDir, 'dist', 'data.js')).default

/** Marche proposte. Le altre si possono sempre scrivere a mano. */
const MAKES = new Set(
  `ABARTH,AIWAYS,AIXAM,ALFA ROMEO,ALPINE,ASTON MARTIN,AUDI,BENTLEY,BMW,BYD,CADILLAC,CHERY,CHEVROLET,CHRYSLER,
  CITROEN,CUPRA,DACIA,DAEWOO,DAIHATSU,DFSK,DODGE,DONGFENG,DR,DS,EVO,FERRARI,FIAT,FORD,GENESIS,GREAT WALL,HONDA,
  HUMMER,HYUNDAI,INEOS,INFINITI,ISUZU,IVECO,JAECOO,JAGUAR,JEEP,KGM,KIA,LADA,LAMBORGHINI,LANCIA,LAND ROVER,
  LEAPMOTOR,LEXUS,LOTUS,LYNK&CO,MAHINDRA,MAN,MASERATI,MAXUS,MAZDA,MCLAREN,MERCEDES-BENZ,MG,MICROCAR,MINI,
  MITSUBISHI,MORGAN,NISSAN,OMODA,OPEL,PEUGEOT,PIAGGIO,POLESTAR,PORSCHE,RAM,RENAULT,ROLLS-ROYCE,ROVER,SAAB,SEAT,
  SKODA,SMART,SSANGYONG,SUBARU,SUZUKI,TATA,TESLA,TOYOTA,VOLKSWAGEN,VOLVO,XPENG,ZEEKR`
    .split(',')
    .map((m) => m.trim()),
)
const CAR_TYPES = new Set([2, 3, 7]) // auto, furgoni/pick-up, SUV e monovolume
const EU_SOURCES = new Set(['eea-co2-monitoring', 'rdw-nl-vehicle-register', 'uk-dft-vehicle-licensing'])
/** Popolarità minima (scala 0-15) per le sigle e per le varianti di un modello già in elenco. */
const MIN_VARIANT_POPULARITY = 7
/** Sotto questa popolarità un nome deve comparire in almeno due registri: esclude refusi, sigle e camper. */
const MIN_SINGLE_SOURCE_POPULARITY = 7
/** Le marche con pochi nomi hanno poco rumore: la regola dei due registri non si applica. */
const SMALL_MAKE_MODELS = 40

/** Allestimenti camper, carrozzieri, motorizzazioni e diciture estere: non sono modelli. */
const NOISE = new RegExp(
  [
    '[()*?/,]', '\\d\\.\\d', '\\b(E2|U9|EURO|KW|KAMPEER\\w*|WOHNMOBI\\w*|BESTEL|REIHE|SERIE|KLASSE|MODIFIED|CAMPING|MOTOR CARAVAN)\\b',
    '\\b(C?D[TC]I|HDI\\w*|TDI|KOMPRESSOR|BLUETEC|4MATIC|XDRIVE|SDRIVE|EDRIVE|EDITION|DOUBLE ?CAB|CREWCAB|DC|SW|S-A|AUTO)\\b',
    '\\b(PARTITION|BUSINESS ?VAN|MULTICAB|STANDARD|LIMOUSINE|STATION WAGON|TAILGATE|NON-CAR|UNKNOWN|MODEL MISSING)\\b',
    '^(AUTO[ -]?(TRAIL|SLEEP|CRUISE)|ADRIA|ROLLER TEAM|BENIMAR|ELDDIS|RAPIDO|BURSTNER|DETHLEFFS|HYMER|SUNLIGHT|CARADO|CAPRON)',
    '^(CHAUSSON|MOBILVETTA|PILOTE|BESSACARR|RIMOR|WESTFALIA|TRIGANO|TRIBUTE|GLOBETROTTER|CARTHAGO|SWIFT$|KNAUS|EG|X244)',
    '^(AMG CLASS|M SERIES|K SERIES|R SERIES|MINI|URBAN|TRANSPORT)$',
  ].join('|'),
)
/** Codici di telaio registrati al posto del modello. */
const CHASSIS_CODES = {
  FIAT: /^(1010|18[35]|230|244|252|2[89]0)$/,
  CITROEN: /^(230|2[89]0|U\d*)$/,
  PEUGEOT: /^(230|253|2[89]0|335)$/,
  'MERCEDES-BENZ': /^([A-Z]$|(1[1-7]\d|20[1-9]|21\d|245|4\d\d|6[03]\d|[89]\d\d)\b)/,
  VOLKSWAGEN: /^(113|181|2[58]\d|800|\d+[A-Z]+\d\w*|VW .*)$/,
}

// Le maschere delle fonti possono superare i 32 bit: niente operatori bit a bit sui number.
const hasBit = (mask, bit) => Math.floor(mask / 2 ** bit) % 2 === 1
const mergeMasks = (a, b) => Number(BigInt(a) | BigInt(b))
const countSources = (mask) => db.sources.filter((_, bit) => hasBit(mask, bit)).length

const keyOf = (name) => name.replace(/[^A-Z0-9#+]/g, '')

function cleanName(make, raw) {
  let name = raw.toUpperCase().trim()
  if (make === 'ALFA ROMEO') name = name.replace(/^ALFA (?=.)/, '')
  // Nomi di gamma in italiano: "3 SERIES" -> "SERIE 3", "A CLASS" -> "CLASSE A".
  const series = name.match(/^(\d) SERIES$/)
  if (series) return `SERIE ${series[1]}`
  const cls = name.match(/^([A-Z]{1,3})[ -]CLASS$/)
  if (cls) return cls[1].length === 1 ? `CLASSE ${cls[1]}` : cls[1]
  if (NOISE.test(name) || name.includes(make) || MAKES.has(name) || CHASSIS_CODES[make]?.test(name)) return null
  return name
}

const euBits = db.sources.flatMap((s, i) => (EU_SOURCES.has(s.source_id) ? [i] : []))
if (euBits.length !== EU_SOURCES.size) throw new Error('Fonti europee non trovate: il formato del pacchetto è cambiato.')
const makeNames = new Map(db.makes.map((m) => [m.make_id, m.make_name.toUpperCase()]))
const popularity = new Map()
for (let i = 0; i < db.popularity.models.length; i += 2) popularity.set(db.popularity.models[i], db.popularity.models[i + 1])

const found = new Map([...MAKES].map((m) => [m, new Map()]))
db.models.forEach(([, makeId, , nameIndex, typeId, sourceMask], row) => {
  const make = makeNames.get(makeId)
  const models = found.get(make)
  if (!models || !CAR_TYPES.has(typeId)) return
  const name = cleanName(make, db.modelNames[nameIndex])
  if (!name) return
  const entry = models.get(keyOf(name)) ?? { name, popularity: 0, sources: 0, eu: false }
  // "ID.4" e "ID4" sono lo stesso modello: si tiene la grafia più completa.
  if (name.length > entry.name.length) entry.name = name
  entry.popularity = Math.max(entry.popularity, popularity.get(row) ?? 0)
  entry.sources = mergeMasks(entry.sources, sourceMask)
  entry.eu ||= euBits.some((bit) => hasBit(sourceMask, bit))
  models.set(keyOf(name), entry)
})

const collator = new Intl.Collator('it', { numeric: true })
const catalog = {}
for (const [make, models] of found) {
  const eu = [...models.values()].filter((m) => m.eu)
  // Le marche recenti o di nicchia (es. DR) non hanno conteggi: si tengono tutti i loro modelli.
  const counted = eu.some((m) => m.popularity > 0)
  const names = eu
    .filter((m) => {
      if (!counted) return true
      if (eu.length > SMALL_MAKE_MODELS && m.popularity < MIN_SINGLE_SOURCE_POPULARITY && countSources(m.sources) < 2) return false
      const isVariant = eu.some((o) => o !== m && o.popularity > 0 && m.name.startsWith(`${o.name} `))
      const isCode = /^\d+[A-Z]*( |$)/.test(m.name) && !/^\d{3}$/.test(m.name)
      return m.popularity >= (isVariant || isCode ? MIN_VARIANT_POPULARITY : 1)
    })
    .map((m) => m.name)
  if (names.length === 0) throw new Error(`Nessun modello per ${make}: controllare il nome della marca.`)
  catalog[make] = names.sort(collator.compare)
}

const lines = Object.entries(catalog)
  .sort(([a], [b]) => collator.compare(a, b))
  .map(([make, models]) => `  ${JSON.stringify(make)}: ${JSON.stringify(models)}`)
writeFileSync(new URL('../src/data/vehicleCatalog.json', import.meta.url), `{\n${lines.join(',\n')}\n}\n`)
console.log(`${lines.length} marche, ${Object.values(catalog).flat().length} modelli.`)
