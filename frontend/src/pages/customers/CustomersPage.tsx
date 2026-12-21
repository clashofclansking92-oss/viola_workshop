import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button'
import { Card, Empty, ErrorBox, Loading, PageHeader, TableWrap } from '../../components/Common'
import { Pagination } from '../../components/Pagination'
import { SearchInput } from '../../components/SearchInput'
import { useData, useDebounced } from '../../hooks/useData'
import { useToast } from '../../hooks/useToast'
import { customersService } from '../../services/customers'
import { formatDate } from '../../utils/format'
import { CustomerFormModal } from './CustomerFormModal'

const LIMIT = 50

export default function CustomersPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [q, setQ] = useState('')
  const [offset, setOffset] = useState(0)
  const [creating, setCreating] = useState(false)
  const query = useDebounced(q)
  const { data, loading, error, reload } = useData(() => customersService.list(query, LIMIT, offset), [query, offset])

  return (
    <>
      <PageHeader title="Clienti" actions={<Button onClick={() => setCreating(true)}>Nuovo cliente</Button>} />
      <Card padded={false}>
        <div className="border-b border-slate-200 p-4">
          <SearchInput
            value={q}
            onChange={(v) => {
              setQ(v)
              setOffset(0)
            }}
            placeholder="Cerca per nome, cognome, ragione sociale, telefono o email"
            className="max-w-lg"
          />
        </div>
        {error && (
          <div className="p-4">
            <ErrorBox message={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && data.items.length === 0 && <Empty>{query ? 'Nessun cliente trovato.' : 'Nessun cliente registrato.'}</Empty>}
        {data && data.items.length > 0 && (
          <>
            <TableWrap>
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>Telefono</th>
                    <th>Email</th>
                    <th>Città</th>
                    <th>Creato il</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((c) => (
                    <tr key={c.id} className="clickable" onClick={() => navigate(`/clienti/${c.id}`)}>
                      <td>
                        <Link to={`/clienti/${c.id}`} className="link" onClick={(e) => e.stopPropagation()}>
                          {c.display_name}
                        </Link>
                        {c.company_name && <span className="block text-xs text-slate-500">{c.last_name} {c.first_name}</span>}
                      </td>
                      <td>{c.phone || '—'}</td>
                      <td>{c.email || '—'}</td>
                      <td>{c.city || '—'}</td>
                      <td>{formatDate(c.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <Pagination total={data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>
      <CustomerFormModal
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(c) => {
          setCreating(false)
          toast.success('Cliente creato.')
          navigate(`/clienti/${c.id}`)
        }}
      />
    </>
  )
}
