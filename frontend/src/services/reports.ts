import { api, downloadCsv } from './api'
import type {
  CompletedWorkOrdersReport,
  DashboardData,
  MonthlyReport,
  OutstandingEstimatesReport,
} from '../types'

export const dashboardService = {
  get: () => api.get<DashboardData>('/dashboard'),
}

export const reportsService = {
  completedWorkOrders: (date_from: string, date_to: string) =>
    api.get<CompletedWorkOrdersReport>('/reports/completed-work-orders', { date_from, date_to }),
  completedWorkOrdersCsv: (date_from: string, date_to: string) =>
    downloadCsv('/reports/completed-work-orders', { date_from, date_to }, `interventi-completati.csv`),
  monthly: (year: number) => api.get<MonthlyReport>('/reports/monthly', { year }),
  monthlyCsv: (year: number) => downloadCsv('/reports/monthly', { year }, `incassi-${year}.csv`),
  outstandingEstimates: () => api.get<OutstandingEstimatesReport>('/reports/outstanding-estimates'),
  outstandingEstimatesCsv: () =>
    downloadCsv('/reports/outstanding-estimates', {}, 'preventivi-in-sospeso.csv'),
}
