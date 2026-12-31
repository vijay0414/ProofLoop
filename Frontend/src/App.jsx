import { BrowserRouter, Route, Routes } from 'react-router-dom';
import {
  CreditCard,
  FileText,
  MessageSquare,
  Navigation,
  UserCircle,
} from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { RoleHomeRedirect, RoleRoute } from './components/auth/RoleRoute';
import { DashboardPage } from './pages/DashboardPage';
import { DesignSystemPage } from './pages/DesignSystemPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { VerifyEmailPage } from './pages/auth/VerifyEmailPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { CustomersPage } from './pages/admin/CustomersPage';
import { TechniciansPage } from './pages/admin/TechniciansPage';
import { ServiceCategoriesPage } from './pages/admin/ServiceCategoriesPage';
import { ServiceTemplatesPage } from './pages/admin/ServiceTemplatesPage';
import { ServiceRequestsPage } from './pages/admin/ServiceRequestsPage';
import { ServiceRecoveryPage } from './pages/admin/ServiceRecoveryPage';
import { EvidenceReviewPage } from './pages/admin/EvidenceReviewPage';
import { ServiceReportsPage } from './pages/admin/ServiceReportsPage';
import { PaymentsPage } from './pages/admin/PaymentsPage';
import { AdminFeedbackPage } from './pages/admin/AdminFeedbackPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { UserManagementPage } from './pages/admin/UserManagementPage';
import { TechnicianOverviewPage } from './pages/technician/TechnicianOverviewPage';
import { TechnicianJobWorkspacePage } from './pages/technician/TechnicianJobWorkspacePage';
import { TechnicianSchedulePage } from './pages/technician/TechnicianSchedulePage';
import { TechnicianActiveServicePage } from './pages/technician/TechnicianActiveServicePage';
import { TechnicianChecklistsPage } from './pages/technician/TechnicianChecklistsPage';
import { TechnicianEvidencePage } from './pages/technician/TechnicianEvidencePage';
import { TechnicianReportsPage } from './pages/technician/TechnicianReportsPage';
import { TechnicianFeedbackPage } from './pages/technician/TechnicianFeedbackPage';
import { TechnicianProfilePage } from './pages/technician/TechnicianProfilePage';
import { CustomerOverviewPage } from './pages/customer/CustomerOverviewPage';
import { RequestServicePage } from './pages/customer/RequestServicePage';
import { CustomerTrackServicePage } from './pages/customer/CustomerTrackServicePage';
import { CustomerReportsPage } from './pages/customer/CustomerReportsPage';
import { CustomerPaymentsPage } from './pages/customer/CustomerPaymentsPage';
import { CustomerProfilePage } from './pages/customer/CustomerProfilePage';
import { CustomerFeedbackPage } from './pages/customer/CustomerFeedbackPage';
import { CustomerRecoveryPage } from './pages/customer/CustomerRecoveryPage';

const isDev = Boolean(import.meta.env.DEV);

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Authentication Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />

            {/* Role-aware root redirect */}
            <Route path="/" element={<RoleHomeRedirect />} />

            {/* Admin-only Console Routes */}
            <Route element={<RoleRoute allowedRoles={['admin']} />}>
              <Route element={<AppLayout />}>
                <Route path="/admin" element={<AdminOverviewPage />} />
                <Route path="/admin/customers" element={<CustomersPage />} />
                <Route path="/admin/technicians" element={<TechniciansPage />} />
                <Route path="/admin/requests" element={<ServiceRequestsPage />} />
                <Route path="/admin/recovery" element={<ServiceRecoveryPage />} />
                <Route path="/admin/categories" element={<ServiceCategoriesPage />} />
                <Route path="/admin/templates" element={<ServiceTemplatesPage />} />
                <Route path="/admin/evidence-review" element={<EvidenceReviewPage />} />
                <Route path="/admin/reports" element={<ServiceReportsPage />} />
                <Route path="/admin/payments" element={<PaymentsPage />} />
                <Route path="/admin/feedback" element={<AdminFeedbackPage />} />
                <Route path="/admin/users" element={<UserManagementPage />} />
                <Route path="/admin/settings" element={<AdminSettingsPage />} />
                <Route path="/system" element={<DashboardPage />} />
                {isDev && <Route path="/design-system" element={<DesignSystemPage />} />}
              </Route>
            </Route>

            {/* Technician-only Console Routes */}
            <Route element={<RoleRoute allowedRoles={['technician']} />}>
              <Route element={<AppLayout />}>
                <Route path="/technician" element={<TechnicianOverviewPage />} />
                <Route path="/technician/jobs" element={<TechnicianOverviewPage />} />
                <Route path="/technician/jobs/:id" element={<TechnicianJobWorkspacePage />} />
                <Route path="/technician/schedule" element={<TechnicianSchedulePage />} />
                <Route path="/technician/active-service" element={<TechnicianActiveServicePage />} />
                <Route path="/technician/checklists" element={<TechnicianChecklistsPage />} />
                <Route path="/technician/evidence" element={<TechnicianEvidencePage />} />
                <Route path="/technician/reports" element={<TechnicianReportsPage />} />
                <Route path="/technician/feedback" element={<TechnicianFeedbackPage />} />
                <Route path="/technician/profile" element={<TechnicianProfilePage />} />
              </Route>
            </Route>

            {/* Customer-only Portal Routes */}
            <Route element={<RoleRoute allowedRoles={['customer']} />}>
              <Route element={<AppLayout />}>
                <Route path="/customer" element={<CustomerOverviewPage />} />
                <Route path="/customer/request-service" element={<RequestServicePage />} />
                <Route
                  path="/customer/requests"
                  element={<CustomerOverviewPage />}
                />
                <Route path="/customer/track" element={<CustomerTrackServicePage />} />
                <Route path="/customer/reports" element={<CustomerReportsPage />} />
                <Route path="/customer/payments" element={<CustomerPaymentsPage />} />
                <Route path="/customer/feedback" element={<CustomerFeedbackPage />} />
                <Route path="/customer/help" element={<CustomerRecoveryPage />} />
                <Route path="/customer/profile" element={<CustomerProfilePage />} />
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
