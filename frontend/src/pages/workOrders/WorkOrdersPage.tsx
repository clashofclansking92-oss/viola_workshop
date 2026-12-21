import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LinkButton } from '../../components/Button'
import { Card, ErrorBox, Loading, PageHeader } from '../../components/Common'
import { Select } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { SearchInput } from '../../components/SearchInput'
import { WorkOrderTable } from '../../components/Tables'
import { useData, useDebounced } from '../../hooks/useData'
import { workOrdersService } from '../../services/workOrders'
import { WORK_ORDER_STATUS, options } from '../../utils/labels'

const LIMIT = 50

const GROUPS = [
  { value: 'aperto,in_lavorazione,attesa_ricambi,attesa_autorizzazione,completato', label: 'In officina (non consegnati)' },
  { value: 'aperto,attesa_ricambi,attesa_autorizzazione', label: 'Da completare' },
]

export default function WorkOrdersPage() {
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState(params.get('stato') ?? '')
  const [offset, setOffset] = useState(0)
  const query = useDebounced(q)
  const { data, loading, error, reload } = useData(
    () => workOrdersService.list({ q: query, status, limit: LIMIT, offset }),
    [query, status, offset],
  )

  const statusOptions = [...GROUPS, ...options(WORK_ORDER_STATUS)]
  const known = status === '' || statusOptions.some((o) => o.value === status)

  return (
    <>
      <PageHeader
        title="Interventi"
        actions={
          <LinkButton to="/interventi/nuovo" variant="primary">
            Nuovo intervento
          </LinkButton>
        }
      />
      <Card padded={false}>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <SearchInput
            value={q}
            onChange={(v) => {
              setQ(v)
              setOffset(0)
            }}
            placeholder="Cerca per numero, targa o cognome"
            className="w-full max-w-md"
          />
          <Select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setOffset(0)
            }}
            className="w-auto"
          >
            <option value="">Tutti gli stati</option>
            {!known && <option value={status}>Filtro personalizzato</option>}
            {statusOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </div>
        {error && (
          <div className="p-4">
            <ErrorBox message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <WorkOrderTable items={data.items} empty={query || status ? 'Nessun intervento trovato.' : 'Nessun intervento registrato.'} />
            {data.items.length > 0 && <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={setOffset} />}
          </>
        )}
      </Card>
    </>
  )
}
