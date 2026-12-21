import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { AppLayout } from '@/components/AppLayout';
import { ThemeProvider } from '@/context/ThemeContext';
import { RequirePermission } from '@/components/RequirePermission';
import { queryClient } from '@/lib/queryClient';
import { Pages, warmUpPages } from '@/lib/routes';
// The sign-in page and the Dashboard (the first thing most people see) are part of the first download.
// Every other page is fetched when it is first needed; see lib/routes.ts.
import Login from '@/pages/Login';
import Dashboard from '@/pages/Dashboard';

/** Once someone is signed in and the first screen is up, quietly fetch the pages they are most likely to open next. */
function PageWarmUp() {
  useEffect(() => warmUpPages(), []);
  return null;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/* v7_startTransition keeps the current page on screen while the next page's code arrives, instead of blanking it. */}
      <BrowserRouter future={{ v7_startTransition: true }}>
        <AuthProvider>
          <ThemeProvider>
            <ToastProvider>
              <Routes>
                <Route path="/login" element={<Login />} />
                <Route
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                      <PageWarmUp />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/people" element={<RequirePermission permission="people.view"><Pages.People /></RequirePermission>} />
                  <Route path="/people/:id" element={<RequirePermission permission="people.view"><Pages.PersonDetail /></RequirePermission>} />
                  <Route path="/companies" element={<RequirePermission permission="companies.view"><Pages.Companies /></RequirePermission>} />
                  <Route path="/companies/:id" element={<RequirePermission permission="companies.view"><Pages.CompanyDetail /></RequirePermission>} />
                  <Route path="/deals" element={<RequirePermission permission="deals.view"><Pages.Deals /></RequirePermission>} />
                  <Route path="/deals/:id" element={<RequirePermission permission="deals.view"><Pages.DealDetail /></RequirePermission>} />
                  <Route path="/reports" element={<RequirePermission permission="deals.view"><Pages.Reports /></RequirePermission>} />
                  <Route path="/tasks" element={<RequirePermission permission="tasks.view"><Pages.Tasks /></RequirePermission>} />
                  <Route path="/contacts" element={<RequirePermission permission="contacts.view"><Pages.Contacts /></RequirePermission>} />
                  <Route path="/analyse/:subject" element={<Pages.Analyse />} />
                  <Route path="/settings" element={<Pages.SettingsLayout />}>
                    <Route index element={<Navigate to="profile" replace />} />
                    <Route path="profile" element={<Pages.MyDetails />} />
                    <Route path="appearance" element={<Pages.Appearance />} />
                    <Route path="navigation" element={<RequirePermission permission="appearance.manage"><Pages.Navigation /></RequirePermission>} />
                    <Route path="users" element={<RequirePermission permission="users.manage"><Pages.Users /></RequirePermission>} />
                    <Route path="roles" element={<RequirePermission permission="profiles.manage"><Pages.RoleProfiles /></RequirePermission>} />
                    <Route path="reference-data" element={<RequirePermission permission="reference.manage"><Pages.ReferenceData /></RequirePermission>} />
          <Route path="hierarchies" element={<RequirePermission permission="hierarchies.view"><Pages.Hierarchies /></RequirePermission>} />
          <Route path="hierarchies/:id" element={<RequirePermission permission="hierarchies.view"><Pages.HierarchyDetail /></RequirePermission>} />
                    <Route path="backups" element={<RequirePermission permission="backups.manage"><Pages.Backups /></RequirePermission>} />
                    <Route path="audit" element={<RequirePermission permission="audit.view"><Pages.Audit /></RequirePermission>} />
                    <Route path="data-model" element={<RequirePermission permission="datamodel.view"><Pages.DataModel /></RequirePermission>} />
                    <Route path="deal-rules" element={<RequirePermission permission="dealrules.manage"><Pages.StageRules /></RequirePermission>} />
                    <Route path="test-data" element={<RequirePermission permission="users.manage"><Pages.TestData /></RequirePermission>} />
                    <Route path="*" element={<Navigate to="profile" replace />} />
                  </Route>
                  {/* Appearance now lives in Settings; keep old links working. */}
                  <Route path="/appearance" element={<Navigate to="/settings/appearance" replace />} />
                  <Route path="/account" element={<Pages.Account />} />
                </Route>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </ToastProvider>
          </ThemeProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
