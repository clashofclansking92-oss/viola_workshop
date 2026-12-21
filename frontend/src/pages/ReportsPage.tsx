import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/Button'
import { Card, Empty, ErrorBox, Loading, Money, PageHeader, TableWrap } from '../components/Common'
import { FormField, Input, Select } from '../components/Form'
import { EstimateTable } from '../components/Tables'
import { useData } from '../hooks/useData'
import { useToast } from '../hooks/useToast'
import { errorMessage } from '../services/api'
import { reportsService } from '../services/reports'
import { firstOfMonth, todayIso } from '../utils/dates'
import { MONTHS, formatDate } from '../utils/format'

type Section = 'completed' | 'monthly' | 'estimates'

export default function ReportsPage() {
  const [section, setSection] = useState<Section>('completed')
  const tabs: { key: Section; label: string }[] = [
    { key: 'completed', label: 'Interventi completati' },
    { key: 'monthly', label: 'Incassi mensili' },
    { key: 'estimates', label: 'Preventivi in sospeso' },
  ]
  return (
    <>
      <PageHeader title="Report" subtitle="Lo storico di clienti e veicoli si esporta dalle rispettive schede." />
      <div className="mb-4 flex flex-wrap gap-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setSection(t.key)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium ${section === t.key ? 'bg-blue-700 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {section === 'completed' && <CompletedReport />}
      {section === 'monthly' && <MonthlyReportSection />}
      {section === 'estimates' && <OutstandingReport />}
    </>
  )
}

function CsvButton({ onClick }: { onClick: () => Promise<void> }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await onClick()
        } catch (e) {
          toast.error(errorMessage(e))
        } finally {
          setBusy(false)
        }
      }}
    >
      Esporta CSV
    </Button>
  )
}

function Th({ children, right }: { children: ReactNode; right?: boolean }) {
  return <th className={right ? 'text-right' : ''}>{children}</th>
}

function CompletedReport() {
  const [from, setFrom] = useState(firstOfMonth(todayIso()))
  const [to, setTo] = useState(todayIso())
  const valid = !!from && !!to && from <= to
  const { data, loading, error, reload } = useData(
    () => (valid ? reportsService.completedWorkOrders(from, to) : Promise.resolve(null)),
    [from, to, valid],
  )

  return (
    <Card title="Interventi completati" padded={false} actions={valid && <CsvButton onClick={() => reportsService.completedWorkOrdersCsv(from, to)} />}>
      <div className="flex flex-wrap items-end gap-4 border-b border-slate-200 p-4">
        <FormField label="Dal">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="Al">
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </FormField>
        {!valid && <p className="pb-2 text-sm text-red-600">L'intervallo di date non è valido.</p>}
      </div>
      {error && (
        <div className="p-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      )}
      {loading && <Loading />}
      {data && !loading && data.items.length === 0 && <Empty>Nessun intervento completato nel periodo.</Empty>}
      {data && !loading && data.items.length > 0 && (
        <TableWrap>
          <table className="table-base">
            <thead>
              <tr>
                <Th>Numero</Th>
                <Th>Completato</Th>
                <Th>Cliente</Th>
                <Th>Veicolo</Th>
                <Th right>Manodopera</Th>
                <Th right>Ricambi</Th>
                <Th right>Altri costi</Th>
                <Th right>Imponibile</Th>
                <Th right>IVA</Th>
                <Th right>Totale</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((w) => (
                <tr key={w.id}>
                  <td>
                    <Link to={`/interventi/${w.id}`} className="link">
                      {w.number}
                    </Link>
                  </td>
                  <td>{formatDate(w.completion_date)}</td>
                  <td>{w.customer.display_name}</td>
                  <td>{w.vehicle.plate}</td>
                  <td className="text-right"><Money value={w.labor} /></td>
                  <td className="text-right"><Money value={w.parts} /></td>
                  <td className="text-right"><Money value={w.other} /></td>
                  <td className="text-right"><Money value={w.subtotal} /></td>
                  <td className="text-right"><Money value={w.vat} /></td>
                  <td className="text-right font-medium"><Money value={w.total} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
              <tr>
                <td className="px-4 py-2.5" colSpan={4}>
                  Totale ({data.items.length} interventi)
                </td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.labor} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.parts} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.other} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.subtotal} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.vat} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.total} /></td>
              </tr>
            </tfoot>
          </table>
        </TableWrap>
      )}
    </Card>
  )
}

function MonthlyReportSection() {
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const { data, loading, error, reload } = useData(() => reportsService.monthly(year), [year])
  const years = Array.from({ length: 8 }, (_, i) => thisYear - i)
  const max = data ? Math.max(0, ...data.months.map((m) => Number(m.total) || 0)) : 0

  return (
    <Card
      title="Incassi mensili"
      padded={false}
      actions={
        <>
          <Select value={year} onChange={(e) => setYear(Number(e.target.value))} className="w-auto py-1" aria-label="Anno">
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </Select>
          <CsvButton onClick={() => reportsService.monthlyCsv(year)} />
        </>
      }
    >
      <p className="border-b border-slate-200 px-4 py-2 text-xs text-slate-500">Calcolati sulla data di pagamento degli interventi.</p>
      {error && (
        <div className="p-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      )}
      {loading && <Loading />}
      {data && !loading && (
        <TableWrap>
          <table className="table-base">
            <thead>
              <tr>
                <Th>Mese</Th>
                <Th right>Interventi</Th>
                <Th right>Manodopera</Th>
                <Th right>Ricambi</Th>
                <Th right>Altri costi</Th>
                <Th right>Imponibile</Th>
                <Th right>IVA</Th>
                <Th right>Totale</Th>
                <th className="w-48"></th>
              </tr>
            </thead>
            <tbody>
              {data.months.map((m) => {
                const pct = max > 0 ? Math.round(((Number(m.total) || 0) / max) * 100) : 0
                return (
                  <tr key={m.month}>
                    <td className="font-medium">{MONTHS[m.month - 1]}</td>
                    <td className="text-right tabular-nums">{m.work_orders}</td>
                    <td className="text-right"><Money value={m.labor} /></td>
                    <td className="text-right"><Money value={m.parts} /></td>
                    <td className="text-right"><Money value={m.other} /></td>
                    <td className="text-right"><Money value={m.subtotal} /></td>
                    <td className="text-right"><Money value={m.vat} /></td>
                    <td className="text-right font-medium"><Money value={m.total} /></td>
                    <td>
                      <div className="h-2.5 w-full rounded-full bg-slate-100" aria-hidden="true">
                        <div className="h-2.5 rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
              <tr>
                <td className="px-4 py-2.5">Totale {data.year}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{data.totals.work_orders}</td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.labor} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.parts} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.other} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.subtotal} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.vat} /></td>
                <td className="px-4 py-2.5 text-right"><Money value={data.totals.total} /></td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </TableWrap>
      )}
    </Card>
  )
}

function OutstandingReport() {
  const { data, loading, error, reload } = useData(() => reportsService.outstandingEstimates(), [])
  return (
    <Card title="Preventivi in sospeso (bozza e in attesa)" padded={false} actions={<CsvButton onClick={() => reportsService.outstandingEstimatesCsv()} />}>
      {error && (
        <div className="p-4">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      )}
      {loading && <Loading />}
      {data && !loading && (
        <>
          <EstimateTable items={data.items} empty="Nessun preventivo in sospeso." />
          {data.items.length > 0 && (
            <div className="flex justify-end gap-4 border-t border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold">
              <span>Totale preventivi in sospeso</span>
              <Money value={data.total_amount} />
            </div>
          )}
        </>
      )}
    </Card>
  )
}
