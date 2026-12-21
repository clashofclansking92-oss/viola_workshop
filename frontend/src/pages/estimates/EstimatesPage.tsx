import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LinkButton } from '../../components/Button'
import { Card, ErrorBox, Loading, PageHeader } from '../../components/Common'
import { Select } from '../../components/Form'
import { Pagination } from '../../components/Pagination'
import { SearchInput } from '../../components/SearchInput'
import { EstimateTable } from '../../components/Tables'
import { useData, useDebounced } from '../../hooks/useData'
import { estimatesService } from '../../services/estimates'
import { ESTIMATE_STATUS, options } from '../../utils/labels'

const LIMIT = 50

export default function EstimatesPage() {
  const [params] = useSearchParams()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState(params.get('stato') ?? '')
  const [offset, setOffset] = useState(0)
  const query = useDebounced(q)
  const { data, loading, error, reload } = useData(
    () => estimatesService.list({ q: query, status, limit: LIMIT, offset }),
    [query, status, offset],
  )

  return (
    <>
      <PageHeader
        title="Preventivi"
        actions={
          <LinkButton to="/preventivi/nuovo" variant="primary">
            Nuovo preventivo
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
            placeholder="Cerca per numero, targa o cliente"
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
            <option value="bozza,in_attesa">In sospeso (bozza + in attesa)</option>
            {options(ESTIMATE_STATUS).map((o) => (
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
            <EstimateTable items={data.items} empty={query || status ? 'Nessun preventivo trovato.' : 'Nessun preventivo registrato.'} />
            {data.items.length > 0 && <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={setOffset} />}
          </>
        )}
      </Card>
    </>
  )
}
