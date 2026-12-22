import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Layout } from './components/Layout'
import { Loading } from './components/Common'
import { useAuth } from './hooks/useAuth'
import LoginPage from './pages/LoginPage'
import DashboardPage from './pages/DashboardPage'
import CustomersPage from './pages/customers/CustomersPage'
import CustomerDetailPage from './pages/customers/CustomerDetailPage'
import VehiclesPage from './pages/vehicles/VehiclesPage'
import VehicleDetailPage from './pages/vehicles/VehicleDetailPage'
import AppointmentsPage from './pages/appointments/AppointmentsPage'
import WorkOrdersPage from './pages/workOrders/WorkOrdersPage'
import WorkOrderNewPage from './pages/workOrders/WorkOrderNewPage'
import WorkOrderDetailPage from './pages/workOrders/WorkOrderDetailPage'
import EstimatesPage from './pages/estimates/EstimatesPage'
import EstimateEditorPage from './pages/estimates/EstimateEditorPage'
import RemindersPage from './pages/reminders/RemindersPage'
import TiresPage from './pages/tires/TiresPage'
import ReportsPage from './pages/ReportsPage'
import SettingsPage from './pages/SettingsPage'

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loading />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <>{children}</>
}

function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold text-slate-900">Pagina non trovata</h1>
      <p className="mt-2 text-sm text-slate-500">La pagina richiesta non esiste.</p>
    </div>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="clienti" element={<CustomersPage />} />
        <Route path="clienti/:id" element={<CustomerDetailPage />} />
        <Route path="veicoli" element={<VehiclesPage />} />
        <Route path="veicoli/:id" element={<VehicleDetailPage />} />
        <Route path="appuntamenti" element={<AppointmentsPage />} />
        <Route path="interventi" element={<WorkOrdersPage />} />
        <Route path="interventi/nuovo" element={<WorkOrderNewPage />} />
        <Route path="interventi/:id" element={<WorkOrderDetailPage />} />
        <Route path="preventivi" element={<EstimatesPage />} />
        <Route path="preventivi/nuovo" element={<EstimateEditorPage />} />
        <Route path="preventivi/:id" element={<EstimateEditorPage />} />
        <Route path="promemoria" element={<RemindersPage />} />
        <Route path="gomme" element={<TiresPage />} />
        <Route path="report" element={<ReportsPage />} />
        <Route path="impostazioni" element={<SettingsPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
