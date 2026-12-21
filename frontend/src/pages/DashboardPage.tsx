import { Link } from 'react-router-dom'
import { Card, ErrorBox, Loading, Money, PageHeader } from '../components/Common'
import { LinkButton } from '../components/Button'
import { AppointmentTable, EstimateTable, ReminderTable, WorkOrderTable } from '../components/Tables'
import { useData } from '../hooks/useData'
import { dashboardService } from '../services/reports'
import { MONTHS, WEEKDAYS } from '../utils/format'
import type { ReactNode } from 'react'

function StatCard({ label, value, to, tone = 'slate' }: { label: string; value: ReactNode; to?: string; tone?: 'slate' | 'blue' | 'amber' | 'green' | 'purple' }) {
  const tones = {
    slate: 'border-l-slate-400',
    blue: 'border-l-blue-600',
    amber: 'border-l-amber-500',
    green: 'border-l-green-600',
    purple: 'border-l-purple-500',
  }
  const body = (
    <div className={`rounded-xl border border-l-4 border-slate-200 bg-white px-4 py-4 shadow-xs ${tones[tone]} ${to ? 'hover:bg-slate-50' : ''}`}>
      <div className="text-xs font-medium tracking-wide text-slate-500 uppercase">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-slate-900">{value}</div>
    </div>
  )
  return to ? <Link to={to}>{body}</Link> : body
}

export default function DashboardPage() {
  const { data, loading, error, reload } = useData(() => dashboardService.get(), [])
  const now = new Date()
  const dayIdx = (now.getDay() + 6) % 7
  const subtitle = `${WEEKDAYS[dayIdx]} ${now.getDate()} ${MONTHS[now.getMonth()].toLowerCase()} ${now.getFullYear()}`

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle={subtitle}
        actions={
          <>
            <LinkButton to="/appuntamenti?nuovo=1">Nuovo appuntamento</LinkButton>
            <LinkButton to="/interventi/nuovo" variant="primary">
              Nuovo intervento
            </LinkButton>
          </>
        }
      />
      {loading && !data && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Appuntamenti oggi" value={data.today_appointments.length} to="/appuntamenti" tone="blue" />
            <StatCard label="Veicoli in officina" value={data.vehicles_in_shop_count} to="/interventi" tone="slate" />
            <StatCard label="Lavori in corso" value={data.in_progress.length} to="/interventi?stato=in_lavorazione" tone="blue" />
            <StatCard label="Lavori da completare" value={data.to_complete.length} to="/interventi?stato=aperto,attesa_ricambi,attesa_autorizzazione" tone="amber" />
            <StatCard label="Preventivi in attesa" value={data.pending_estimates.length} to="/preventivi?stato=in_attesa" tone="purple" />
            <StatCard label="Completati nel mese" value={data.completed_month_count} to="/report" tone="green" />
          </div>

          <div className="grid gap-6 xl:grid-cols-3">
            <Card title="Incassi del mese" className="xl:col-span-1">
              <div className="text-3xl font-semibold text-green-700">
                <Money value={data.revenue_month} />
              </div>
              <p className="mt-1 text-xs text-slate-500">Totale IVA inclusa degli interventi pagati nel mese corrente.</p>
              <Link to="/report" className="link mt-3 inline-block text-sm">
                Vai ai report
              </Link>
            </Card>
            <Card title="Appuntamenti di oggi" className="xl:col-span-2" padded={false} actions={<Link to="/appuntamenti" className="link text-sm">Calendario</Link>}>
              <AppointmentTable items={data.today_appointments} showDate={false} empty="Nessun appuntamento per oggi." />
            </Card>
          </div>

          <Card title="Prossime manutenzioni" padded={false} actions={<Link to="/promemoria" className="link text-sm">Tutti i promemoria</Link>}>
            <ReminderTable items={data.upcoming_maintenance} empty="Nessuna manutenzione in programma." />
          </Card>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card title="Lavori in corso" padded={false}>
              <WorkOrderTable items={data.in_progress} empty="Nessun lavoro in corso." />
            </Card>
            <Card title="Lavori da completare" padded={false}>
              <WorkOrderTable items={data.to_complete} empty="Nessun lavoro da completare." />
            </Card>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card title="Preventivi in attesa di approvazione" padded={false}>
              <EstimateTable items={data.pending_estimates} empty="Nessun preventivo in attesa." />
            </Card>
            <Card title="Interventi completati di recente" padded={false}>
              <WorkOrderTable items={data.recent_completed} empty="Nessun intervento completato." />
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
