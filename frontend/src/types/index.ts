// Tipi TypeScript che rispecchiano il contratto docs/API.md.
// Importi e quantità decimali sono stringhe ("12.50").

export type Decimal = string

export interface Paginated<T> {
  items: T[]
  total: number
}

export interface CustomerRef {
  id: number
  display_name: string
  phone: string | null
}

export interface VehicleRef {
  id: number
  plate: string
  description: string
  mileage: number | null
}

export interface Totals {
  labor: Decimal
  parts: Decimal
  other: Decimal
  subtotal: Decimal
  vat_rate: Decimal
  vat: Decimal
  total: Decimal
}

// ---- Auth ----
export interface LoginResponse {
  access_token: string
  token_type: string
  expires_at: string
}

export interface User {
  id: number
  username: string
  full_name: string | null
}

// ---- Clienti ----
export interface CustomerIn {
  first_name: string
  last_name: string
  company_name: string | null
  tax_code: string | null
  phone: string
  email: string
  address: string
  postal_code: string
  city: string
  notes: string
  whatsapp_consent: boolean
  email_consent: boolean
}

export interface CustomerOut extends CustomerIn {
  id: number
  display_name: string
  created_at: string
}

export interface CustomerDetail extends CustomerOut {
  vehicles: VehicleOut[]
}

export interface CustomerHistory {
  work_orders: WorkOrderListItem[]
  estimates: EstimateListItem[]
  appointments: AppointmentOut[]
}

// ---- Veicoli ----
export interface VehicleIn {
  customer_id: number
  plate: string
  brand: string
  model: string
  version: string
  fuel_type: string
  engine_cc: number | null
  registration_year: number | null
  vin: string | null
  mileage: number | null
  notes: string
}

export interface VehicleOut extends VehicleIn {
  id: number
  description: string
  created_at: string
}

export interface VehicleListItem extends VehicleOut {
  customer: CustomerRef
}

export interface MaintenanceHistoryOut {
  id: number
  maintenance_type: string
  performed_date: string
  mileage: number | null
  notes: string | null
  work_order_id: number | null
}

export interface VehicleHistory {
  work_orders: WorkOrderListItem[]
  estimates: EstimateListItem[]
  appointments: AppointmentOut[]
  reminders: ReminderOut[]
  maintenance_history: MaintenanceHistoryOut[]
}

// ---- Appuntamenti ----
export type AppointmentStatus = 'programmato' | 'confermato' | 'in_lavorazione' | 'completato' | 'annullato'

export interface AppointmentIn {
  customer_id: number
  vehicle_id: number
  date: string
  start_time: string
  duration_minutes: number
  description: string
  technician: string
  status: AppointmentStatus
}

export interface AppointmentOut {
  id: number
  customer_id: number
  vehicle_id: number
  customer: CustomerRef
  vehicle: VehicleRef
  date: string
  start_time: string
  end_time: string
  duration_minutes: number
  description: string | null
  technician: string | null
  status: AppointmentStatus
  created_at: string
}

// ---- Interventi ----
export type WorkOrderStatus =
  | 'aperto'
  | 'in_lavorazione'
  | 'attesa_ricambi'
  | 'attesa_autorizzazione'
  | 'completato'
  | 'consegnato'

export interface NextReminderIn {
  maintenance_type: string
  next_date: string
  interval_months: number | null
  next_mileage: number | null
  interval_km: number | null
}

export interface NextReminderOut extends Omit<NextReminderIn, 'next_date'> {
  id: number
  next_date: string | null
  status: ReminderStatus
}

export interface WorkOrderIn {
  customer_id: number
  vehicle_id: number
  entry_date: string
  expected_completion_date: string | null
  completion_date: string | null
  paid_date: string | null
  mileage: number | null
  complaint: string
  diagnosis: string
  work_performed: string
  internal_notes: string
  status: WorkOrderStatus
  vat_rate: Decimal | null
  next_reminder: NextReminderIn | null
}

export interface WorkOrderListItem {
  id: number
  number: string
  customer: CustomerRef
  vehicle: VehicleRef
  entry_date: string
  expected_completion_date: string | null
  completion_date: string | null
  paid_date: string | null
  status: WorkOrderStatus
  total: Decimal
  complaint: string | null
}

export type TaskStatus = 'da_fare' | 'in_corso' | 'completata'

export interface TaskIn {
  description: string
  category: string
  estimated_hours: Decimal
  actual_hours: Decimal | null
  hourly_rate: Decimal | null
  status: TaskStatus
  notes: string
}

export interface TaskOut extends Omit<TaskIn, 'hourly_rate'> {
  id: number
  hourly_rate: Decimal
  labor_total: Decimal
}

export interface PartIn {
  description: string
  part_number: string
  quantity: Decimal
  unit_price: Decimal
}

export interface PartOut extends PartIn {
  id: number
  total: Decimal
}

export interface OtherCostIn {
  description: string
  quantity: Decimal
  unit_cost: Decimal
}

export interface OtherCostOut extends OtherCostIn {
  id: number
  total: Decimal
}

export interface WorkOrderDetail extends WorkOrderListItem {
  customer_id: number
  vehicle_id: number
  mileage: number | null
  complaint: string | null
  diagnosis: string | null
  work_performed: string | null
  internal_notes: string | null
  vat_rate: Decimal
  estimate_id: number | null
  estimate_number: string | null
  tasks: TaskOut[]
  parts: PartOut[]
  other_costs: OtherCostOut[]
  totals: Totals
  reminder: NextReminderOut | null
  created_at: string
}

// ---- Preventivi ----
export type EstimateStatus = 'bozza' | 'in_attesa' | 'approvato' | 'rifiutato'
export type EstimateItemType = 'manodopera' | 'ricambio' | 'altro'

export interface EstimateItemIn {
  item_type: EstimateItemType
  description: string
  part_number: string
  category: string
  quantity: Decimal
  unit_price: Decimal
}

export interface EstimateItemOut extends EstimateItemIn {
  id: number
  total: Decimal
}

export interface EstimateIn {
  customer_id: number
  vehicle_id: number
  issue_date: string
  valid_until: string | null
  description: string
  notes: string
  status: EstimateStatus
  vat_rate: Decimal | null
  items: EstimateItemIn[]
}

export interface EstimateListItem {
  id: number
  number: string
  customer: CustomerRef
  vehicle: VehicleRef
  issue_date: string
  valid_until: string | null
  status: EstimateStatus
  total: Decimal
  work_order_id: number | null
}

export interface EstimateDetail extends EstimateListItem {
  customer_id: number
  vehicle_id: number
  description: string | null
  notes: string | null
  vat_rate: Decimal
  items: EstimateItemOut[]
  totals: Totals
  work_order_number: string | null
  created_at: string
}

// ---- Promemoria ----
export type ReminderStatus = 'attivo' | 'completato'
export type DueStatus = 'scaduta' | 'in_scadenza' | 'programmata' | 'completata'

export interface ReminderIn {
  vehicle_id: number
  maintenance_type: string
  last_date: string | null
  last_mileage: number | null
  next_date: string | null
  next_mileage: number | null
  interval_months: number | null
  interval_km: number | null
  notes: string
}

export type NoticeStatus =
  | 'programmato'
  | 'inviato'
  | 'inviato_manuale'
  | 'errore'
  | 'in_invio'
  | 'bloccato'
  | 'da_reinviare'
  | 'disattivato'
  | 'non_previsto'

/** Avviso al cliente collegato a un promemoria. */
export interface NoticeOut {
  status: NoticeStatus
  reason: string
  send_date: string | null
  channel: 'whatsapp' | 'email' | null
  sent_at: string | null
  error: string
  blocked: boolean
}

export interface ReminderOut extends ReminderIn {
  id: number
  status: ReminderStatus
  due_status: DueStatus
  vehicle: VehicleRef
  customer: CustomerRef
  notice: NoticeOut | null
}

export interface ReminderCompleteIn {
  performed_date: string
  mileage: number | null
  notes: string
  next_date: string | null
  next_mileage: number | null
  schedule_next: boolean
  work_order_id: number | null
}

export interface ReminderCompleteOut {
  completed: ReminderOut
  next: ReminderOut | null
}

// ---- Notifiche ----
export type NotificationKind = 'reminder' | 'estimate' | 'work_order' | 'appointment' | 'tire_set'

export interface MessageOut {
  subject: string
  text: string
  email: string | null
  phone: string | null
  whatsapp_phone: string | null
  whatsapp_url: string | null
  email_enabled: boolean
  attachment: string | null
}

// ---- Impostazioni ----
export interface SettingsIn {
  workshop_name: string
  address: string
  phone: string
  email: string
  vat_number: string
  vat_rate: Decimal
  default_hourly_rate: Decimal
  document_notes: string
}

export interface SettingsOut extends SettingsIn {
  email_enabled: boolean
}

export interface WhatsAppSettingsIn {
  wa_auto_reminders: boolean
  wa_auto_tires: boolean
  wa_days_before: number
  tire_winter_day: number
  tire_winter_month: number
  tire_summer_day: number
  tire_summer_month: number
}

export interface WhatsAppSettings extends WhatsAppSettingsIn {
  configured: boolean
  email_configured: boolean
  customers_with_consent: number
  customers_with_email_consent: number
}

export interface WhatsAppMessage {
  id: number
  kind: 'reminder' | 'tires' | 'test'
  status: 'in_invio' | 'inviato' | 'errore'
  channel: 'whatsapp' | 'email'
  manual: boolean
  phone: string
  email: string
  error: string
  attempted_at: string
  customer_name: string | null
  plate: string | null
}

export interface Category {
  id: number
  name: string
}

// ---- Dashboard ----
export interface DashboardData {
  today_appointments: AppointmentOut[]
  upcoming_appointments: AppointmentOut[]
  vehicles_in_shop_count: number
  in_progress: WorkOrderListItem[]
  to_complete: WorkOrderListItem[]
  pending_estimates: EstimateListItem[]
  completed_month_count: number
  recent_completed: WorkOrderListItem[]
  revenue_month: Decimal
  upcoming_maintenance: ReminderOut[]
}

// ---- Report ----
export interface CompletedWorkOrderRow extends WorkOrderListItem {
  labor: Decimal
  parts: Decimal
  other: Decimal
  subtotal: Decimal
  vat: Decimal
}

export interface CompletedWorkOrdersReport {
  items: CompletedWorkOrderRow[]
  totals: Totals
}

export interface MonthlyRow {
  month: number
  work_orders: number
  labor: Decimal
  parts: Decimal
  other: Decimal
  subtotal: Decimal
  vat: Decimal
  total: Decimal
}

export interface MonthlyReport {
  year: number
  months: MonthlyRow[]
  totals: Omit<MonthlyRow, 'month'>
}

export interface OutstandingEstimatesReport {
  items: EstimateListItem[]
  total_amount: Decimal
}

// ---- Gomme ----

export type TireSeason = 'estive' | 'invernali'
export type TireStatus = 'montato' | 'in_deposito' | 'riconsegnato' | 'smaltito'
export type TireRemovedAction = 'in_deposito' | 'riconsegnato' | 'smaltito'

export interface TireSetData {
  season: TireSeason
  brand: string
  model: string
  code: string
  dot: string
  quantity: number
  with_rims: boolean
  tread_depth_mm: string | null
  notes: string
}

export interface TireSetIn extends TireSetData {
  vehicle_id: number
  status: TireStatus
  storage_location: string
  stored_since: string | null
}

export interface TireSetOut extends TireSetIn {
  id: number
  vehicle: VehicleRef
  customer: CustomerRef
}

export interface TireChangeIn {
  vehicle_id: number
  change_date: string
  mileage: number | null
  mounted_set_id: number | null
  new_set: TireSetData | null
  removed_action: TireRemovedAction | null
  storage_location: string
  notes: string
}

export interface TireSetSummary {
  id: number
  season: TireSeason
  brand: string
  model: string
  code: string
}

export interface TireChangeOut {
  id: number
  vehicle_id: number
  change_date: string
  mileage: number | null
  removed_action: TireRemovedAction | null
  notes: string
  mounted_set: TireSetSummary | null
  removed_set: TireSetSummary | null
  vehicle: VehicleRef
  customer: CustomerRef
}
