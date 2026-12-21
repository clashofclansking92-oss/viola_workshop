import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, Empty, ErrorBox, Loading, PageHeader, TableWrap } from '../../components/Common'
import { Pagination } from '../../components/Pagination'
import { SearchInput } from '../../components/SearchInput'
import { useData, useDebounced } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { vehiclesService } from '../../services/vehicles'
import { formatKm } from '../../utils/format'
import { VehicleFormModal } from './VehicleFormModal'

const LIMIT = 50

export default function VehiclesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [offset, setOffset] = useState(0)
  const [creating, setCreating] = useState(false)
  const query = useDebounced(q)
  const { data, loading, error, reload } = useData(() => vehiclesService.list({ q: query, limit: LIMIT, offset }), [query, offset])

  return (
    <>
      <PageHeader title="Veicoli" actions={<Button onClick={() => setCreating(true)}>Nuovo veicolo</Button>} />
      <Card padded={false}>
        <div className="border-b border-slate-200 p-4">
          <SearchInput
            value={q}
            onChange={(v) => {
              setQ(v)
              setOffset(0)
            }}
            placeholder="Cerca per targa, marca, modello o telaio"
            className="max-w-lg"
          />
        </div>
        {error && (
          <div className="p-4">
            <ErrorBox message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && data.items.length === 0 && <Empty>{query ? 'Nessun veicolo trovato.' : 'Nessun veicolo registrato.'}</Empty>}
        {data && data.items.length > 0 && (
          <>
            <TableWrap>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Targa</th>
                    <th>Veicolo</th>
                    <th>Cliente</th>
                    <th>Alimentazione</th>
                    <th>Anno</th>
                    <th>Km</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((v) => (
                    <tr key={v.id} className="clickable" onClick={() => navigate(`/veicoli/${v.id}`)}>
                      <td>
                        <Link to={`/veicoli/${v.id}`} className="link font-mono" onClick={(e) => e.stopPropagation()}>
                          {v.plate}
                        </Link>
                      </td>
                      <td>{v.description}</td>
                      <td>
                        <Link to={`/clienti/${v.customer.id}`} className="link" onClick={(e) => e.stopPropagation()}>
                          {v.customer.display_name}
                        </Link>
                      </td>
                      <td>{v.fuel_type || '—'}</td>
                      <td>{v.registration_year ?? '—'}</td>
                      <td>{formatKm(v.mileage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>
      <VehicleFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(v) => {
          setCreating(false)
          toast.success('Veicolo creato.')
          navigate(`/veicoli/${v.id}`)
        }}
      />
    </>
  )
}
