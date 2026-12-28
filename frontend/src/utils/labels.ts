// Etichette italiane e colori per tutti gli stati definiti in docs/API.md.

import type {
  AppointmentStatus,
  DueStatus,
  EstimateItemType,
  EstimateStatus,
  NoticeStatus,
  ReminderStatus,
  TaskStatus,
  TireRemovedAction,
  TireSeason,
  TireStatus,
  WorkOrderStatus,
} from '../types'

export type BadgeColor = 'slate' | 'blue' | 'indigo' | 'amber' | 'orange' | 'green' | 'red' | 'purple' | 'teal'

interface StatusDef {
  label: string
  color: BadgeColor
}

export const APPOINTMENT_STATUS: Record<AppointmentStatus, StatusDef> = {
  programmato: { label: 'Programmato', color: 'slate' },
  confermato: { label: 'Confermato', color: 'blue' },
  in_lavorazione: { label: 'In lavorazione', color: 'amber' },
  completato: { label: 'Completato', color: 'green' },
  annullato: { label: 'Annullato', color: 'red' },
}

export const WORK_ORDER_STATUS: Record<WorkOrderStatus, StatusDef> = {
  aperto: { label: 'Aperto', color: 'slate' },
  in_lavorazione: { label: 'In lavorazione', color: 'blue' },
  attesa_ricambi: { label: 'In attesa ricambi', color: 'orange' },
  attesa_autorizzazione: { label: 'In attesa autorizzazione cliente', color: 'purple' },
  completato: { label: 'Completato', color: 'green' },
  consegnato: { label: 'Consegnato', color: 'teal' },
}

export const TASK_STATUS: Record<TaskStatus, StatusDef> = {
  da_fare: { label: 'Da fare', color: 'slate' },
  in_corso: { label: 'In corso', color: 'blue' },
  completata: { label: 'Completata', color: 'green' },
}

export const ESTIMATE_STATUS: Record<EstimateStatus, StatusDef> = {
  bozza: { label: 'Bozza', color: 'slate' },
  in_attesa: { label: 'In attesa di approvazione', color: 'amber' },
  approvato: { label: 'Approvato', color: 'green' },
  rifiutato: { label: 'Rifiutato', color: 'red' },
}

export const NOTICE_STATUS: Record<NoticeStatus, StatusDef> = {
  programmato: { label: 'Programmato', color: 'blue' },
  inviato: { label: 'Inviato', color: 'green' },
  inviato_manuale: { label: 'Inviato manualmente', color: 'teal' },
  errore: { label: 'Invio non riuscito', color: 'red' },
  in_invio: { label: 'Esito incerto', color: 'amber' },
  bloccato: { label: 'Bloccato', color: 'slate' },
  da_reinviare: { label: 'Da inviare di nuovo', color: 'orange' },
  disattivato: { label: 'Automatico disattivato', color: 'slate' },
  non_previsto: { label: 'Non previsto', color: 'slate' },
}

export const DUE_STATUS: Record<DueStatus, StatusDef> = {
  scaduta: { label: 'Scaduta', color: 'red' },
  in_scadenza: { label: 'In scadenza', color: 'amber' },
  programmata: { label: 'Programmata', color: 'blue' },
  completata: { label: 'Completata', color: 'green' },
}

export const REMINDER_STATUS: Record<ReminderStatus, StatusDef> = {
  attivo: { label: 'Attivo', color: 'blue' },
  completato: { label: 'Completato', color: 'green' },
}

export const ITEM_TYPE: Record<EstimateItemType, string> = {
  manodopera: 'Manodopera',
  ricambio: 'Ricambio',
  altro: 'Altro',
}

export function options<K extends string>(map: Record<K, StatusDef>): { value: K; label: string }[] {
  return (Object.keys(map) as K[]).map((k) => ({ value: k, label: map[k].label }))
}

export const FUEL_TYPES = ['Benzina', 'Diesel', 'GPL', 'Metano', 'Ibrida', 'Elettrica', 'Altro']

export const TIRE_SEASON: Record<TireSeason, StatusDef> = {
  estive: { label: 'Estive', color: 'amber' },
  invernali: { label: 'Invernali', color: 'blue' },
}

export const TIRE_STATUS: Record<TireStatus, StatusDef> = {
  montato: { label: 'Montate', color: 'green' },
  in_deposito: { label: 'In deposito', color: 'purple' },
  riconsegnato: { label: 'Riconsegnate', color: 'slate' },
  smaltito: { label: 'Smaltite', color: 'red' },
}

/** Destinazione delle gomme smontate durante un cambio. */
export const TIRE_REMOVED_ACTION: Record<TireRemovedAction, string> = {
  in_deposito: 'Tenute in deposito',
  riconsegnato: 'Riconsegnate al cliente',
  smaltito: 'Smaltite',
}
