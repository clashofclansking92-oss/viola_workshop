// Etichette italiane e colori per tutti gli stati definiti in docs/API.md.

import type {
  AppointmentStatus,
  DueStatus,
  EstimateItemType,
  EstimateStatus,
  ReminderStatus,
  TaskStatus,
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
