import catalog from '../data/vehicleCatalog.json'

/** Confronto tollerante: ignora maiuscole, accenti, spazi e punteggiatura ("Citroën" = "CITROEN", "id4" = "ID.4"). */
export function searchKey(text: string): string {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9#+]/g, '')
}

export const VEHICLE_MAKES: string[] = Object.keys(catalog)

const NO_MODELS: string[] = []
const modelsByMake = new Map(Object.entries(catalog).map(([make, models]) => [searchKey(make), models]))

/** Modelli suggeriti per la marca; elenco vuoto se la marca non è nel catalogo. */
export function modelsOf(make: string): string[] {
  return modelsByMake.get(searchKey(make)) ?? NO_MODELS
}

/** Al cambio di marca svuota il modello se appartiene a un'altra marca; un testo libero viene conservato. */
export function modelForMake(model: string, make: string): string {
  const key = searchKey(model)
  const isIn = (models: string[]) => models.some((m) => searchKey(m) === key)
  return isIn(modelsOf(make)) || ![...modelsByMake.values()].some(isIn) ? model : ''
}
