import type { ReactNode } from 'react'
import type { AppointmentStatus, DueStatus, EstimateStatus, NoticeStatus, ReminderStatus, TaskStatus, TireSeason, TireStatus, WorkOrderStatus } from '../types'
import {
  APPOINTMENT_STATUS,
  DUE_STATUS,
  ESTIMATE_STATUS,
  NOTICE_STATUS,
  REMINDER_STATUS,
  TASK_STATUS,
  TIRE_SEASON,
  TIRE_STATUS,
  WORK_ORDER_STATUS,
  type BadgeColor,
} from '../utils/labels'

const COLORS: Record<BadgeColor, string> = {
  slate: 'bg-slate-100 text-slate-700 ring-slate-300',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  orange: 'bg-orange-50 text-orange-700 ring-orange-200',
  green: 'bg-green-50 text-green-700 ring-green-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  purple: 'bg-purple-50 text-purple-700 ring-purple-200',
  teal: 'bg-teal-50 text-teal-700 ring-teal-200',
}

export function Badge({ color, children }: { color: BadgeColor; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset ${COLORS[color]}`}>
      {children}
    </span>
  )
}

type StatusBadgeProps =
  | { kind: 'appointment'; status: AppointmentStatus }
  | { kind: 'work_order'; status: WorkOrderStatus }
  | { kind: 'task'; status: TaskStatus }
  | { kind: 'estimate'; status: EstimateStatus }
  | { kind: 'due'; status: DueStatus }
  | { kind: 'notice'; status: NoticeStatus }
  | { kind: 'reminder'; status: ReminderStatus }
  | { kind: 'tire_season'; status: TireSeason }
  | { kind: 'tire'; status: TireStatus }

const MAPS = {
  appointment: APPOINTMENT_STATUS,
  work_order: WORK_ORDER_STATUS,
  task: TASK_STATUS,
  estimate: ESTIMATE_STATUS,
  due: DUE_STATUS,
  notice: NOTICE_STATUS,
  reminder: REMINDER_STATUS,
  tire_season: TIRE_SEASON,
  tire: TIRE_STATUS,
} as const

export function StatusBadge(props: StatusBadgeProps) {
  const map = MAPS[props.kind] as Record<string, { label: string; color: BadgeColor }>
  const def = map[props.status] ?? { label: props.status, color: 'slate' as BadgeColor }
  return <Badge color={def.color}>{def.label}</Badge>
}
