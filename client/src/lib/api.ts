import axios from 'axios';

export const TOKEN_KEY = 'crm_token';

export const api = axios.create({
  baseURL: '/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      // Session expired, or ended by a password change on another device.
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    } else if (status === 403 && error.response?.data?.code === 'PASSWORD_CHANGE_REQUIRED') {
      if (window.location.pathname !== '/account') {
        window.location.href = '/account';
      }
    }
    return Promise.reject(error);
  },
);

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: string | string[] } | undefined;
    if (data?.message) {
      return Array.isArray(data.message) ? data.message.join(', ') : data.message;
    }
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'An unexpected error occurred';
}

// ---- Phase 2: Releases ----
export function fetchReleases(projectId?: string, status?: string, page = 1, limit = 100) {
  return api.get('/releases', { params: { projectId, status, page, limit } });
}

export function createRelease(data: { name: string; version: string; projectId?: string; plannedDate?: string; status?: string }) {
  return api.post('/releases', data);
}

export function fetchRelease(id: string) {
  return api.get(`/releases/${id}`);
}

export function updateRelease(id: string, data: Partial<{ name: string; version: string; plannedDate: string; status: string; goNoGoDecision: string }>) {
  return api.patch(`/releases/${id}`, data);
}

export function deleteRelease(id: string) {
  return api.delete(`/releases/${id}`);
}

// ---- Phase 2: Test Results ----
export function fetchTestResults(releaseId?: string, status?: string, page = 1, limit = 100) {
  return api.get('/test-results', { params: { releaseId, status, page, limit } });
}

export function createTestResult(data: { releaseId: string; testName: string; status?: string; errorMessage?: string; linkedIssueId?: string }) {
  return api.post('/test-results', data);
}

export function updateTestResult(id: string, data: Partial<{ testName: string; status: string; errorMessage: string; linkedIssueId: string }>) {
  return api.patch(`/test-results/${id}`, data);
}

export function deleteTestResult(id: string) {
  return api.delete(`/test-results/${id}`);
}

// ---- Phase 2: Approval Gates ----
export function fetchApprovalGates(releaseId?: string, status?: string, page = 1, limit = 100) {
  return api.get('/approval-gates', { params: { releaseId, status, page, limit } });
}

export function createApprovalGate(data: { releaseId: string; gateType: string; status?: string; comments?: string; approved?: boolean }) {
  return api.post('/approval-gates', data);
}

export function updateApprovalGate(id: string, data: Partial<{ gateType: string; status: string; comments: string; approved: boolean }>) {
  return api.patch(`/approval-gates/${id}`, data);
}

export function deleteApprovalGate(id: string) {
  return api.delete(`/approval-gates/${id}`);
}

// ---- Phase 2: Programmes ----
export function fetchProgrammes(status?: string, page = 1, limit = 100) {
  return api.get('/programmes', { params: { status, page, limit } });
}

export function createProgramme(data: { name: string; startDate?: string; endDate?: string; status?: string }) {
  return api.post('/programmes', data);
}

export function fetchProgramme(id: string) {
  return api.get(`/programmes/${id}`);
}

export function updateProgramme(id: string, data: Partial<{ name: string; startDate: string; endDate: string; status: string; onTimePercentage: number; utilizationPercent: number; activeRiskCount: number }>) {
  return api.patch(`/programmes/${id}`, data);
}

export function deleteProgramme(id: string) {
  return api.delete(`/programmes/${id}`);
}
