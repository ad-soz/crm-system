import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type {
  Company,
  Person,
  Deal,
  Task,
  Contact,
  Paginated,
  DashboardSummary,
  PipelineStage,
  User,
  ReferenceCatalog,
  ReferenceListResponse,
  ReferenceListKey,
} from '@/types';

// ---- Dashboard ----
// Each page's first request is defined once, here, so that the page and the menu's
// "warm up on hover" ask for exactly the same thing and share one cache entry.
export const dashboardQuery = () => ({
  queryKey: ['dashboard'] as const,
  queryFn: async () => (await api.get<DashboardSummary>('/dashboard')).data,
});
export function useDashboard() {
  return useQuery(dashboardQuery());
}

// ---- Companies ----
export const companiesQuery = (params: { page?: number; search?: string } = {}) => ({
  queryKey: ['companies', params] as const,
  queryFn: async () => (await api.get<Paginated<Company>>('/companies', { params })).data,
});
export function useCompanies(params: { page?: number; search?: string } = {}) {
  return useQuery(companiesQuery(params));
}

export function useCompany(id: string | undefined) {
  return useQuery({
    queryKey: ['company', id],
    queryFn: async () => (await api.get<Company>(`/companies/${id}`)).data,
    enabled: !!id,
  });
}

/** A company as the dropdowns need it: its id and name only. */
export type CompanyOption = Pick<Company, 'id' | 'name'>;
/** A person as the dropdowns need them: id and name only. */
export type PersonOption = Pick<Person, 'id' | 'firstName' | 'lastName' | 'companyId'>;

// The dropdowns in the forms (and the company filter on People) only show names, so they ask the server
// for names only (fields=options), not each record's industries, counts, company and owner.
export const allCompaniesQuery = () => ({
  queryKey: ['companies-all'] as const,
  queryFn: async () =>
    (await api.get<Paginated<CompanyOption>>('/companies', { params: { limit: 500, fields: 'options' } })).data.data,
});
export function useAllCompanies() {
  return useQuery(allCompaniesQuery());
}

// ---- People ----
export const peopleQuery = (params: { page?: number; search?: string; companyId?: string } = {}) => ({
  queryKey: ['people', params] as const,
  queryFn: async () => (await api.get<Paginated<Person>>('/people', { params })).data,
});
export function usePeople(params: { page?: number; search?: string; companyId?: string } = {}) {
  return useQuery(peopleQuery(params));
}

export function usePerson(id: string | undefined) {
  return useQuery({
    queryKey: ['person', id],
    queryFn: async () => (await api.get<Person>(`/people/${id}`)).data,
    enabled: !!id,
  });
}

export const allPeopleQuery = () => ({
  queryKey: ['people-all'] as const,
  queryFn: async () =>
    (await api.get<Paginated<PersonOption>>('/people', { params: { limit: 500, fields: 'options' } })).data.data,
});
export function useAllPeople() {
  return useQuery(allPeopleQuery());
}

// ---- Deals ----
export const dealsQuery = (params: { stageId?: string; limit?: number } = {}) => ({
  queryKey: ['deals', params] as const,
  queryFn: async () => (await api.get<Paginated<Deal>>('/deals', { params })).data,
});
export function useDeals(params: { stageId?: string; limit?: number } = {}, options: { enabled?: boolean } = {}) {
  return useQuery({ ...dealsQuery(params), enabled: options.enabled ?? true });
}

export function useDeal(id: string | undefined) {
  return useQuery({
    queryKey: ['deal', id],
    queryFn: async () => (await api.get<Deal>(`/deals/${id}`)).data,
    enabled: !!id,
  });
}

/** How deals change over time. Always re-read when the page opens, so it never shows stale figures. */
export function useDealReport(months: number, ownerId: string) {
  return useQuery({
    queryKey: ['report-deals', months, ownerId],
    queryFn: async () =>
      (
        await api.get<import('@/types').DealReport>('/reports/deals', {
          params: { months, ...(ownerId ? { ownerId } : {}) },
        })
      ).data,
    staleTime: 0,
    // Keep showing the previous figures while a new period or person loads.
    placeholderData: (previous) => previous,
  });
}

/** A deal's stage moves, newest first. */
export function useDealHistory(id: string | undefined) {
  return useQuery({
    queryKey: ['deal-history', id],
    queryFn: async () => (await api.get<import('@/types').DealStageChange[]>(`/deals/${id}/history`)).data,
    enabled: !!id,
  });
}

// ---- Deal stage rules ----
/** Moving a deal to `stageId` needs it to have already been through every stage in `requiresStageIds`. */
export interface StageRule {
  stageId: string;
  requiresStageIds: string[];
}
export function useStageRules() {
  return useQuery({
    queryKey: ['stage-rules'],
    queryFn: async () => (await api.get<{ rules: StageRule[] }>('/stage-rules')).data.rules,
    // An administrator is editing these; always show what is saved now.
    staleTime: 0,
  });
}
/**
 * The stages a deal may not move to right now, each with the reason (empty when
 * nothing is ruled out). Used to refuse a move as soon as it is tried, before
 * a comment is asked for. The server checks again when the move is saved.
 */
export function stageMovesQuery(dealId: string) {
  return {
    queryKey: ['stage-moves', dealId],
    queryFn: async () => (await api.get<{ blocked: Record<string, string> }>(`/deals/${dealId}/stage-moves`)).data.blocked ?? {},
    // Long enough to cover a drag and its drop, short enough that a rule change shows up quickly.
    staleTime: 10_000,
  };
}
export function useStageMoves(dealId: string | undefined) {
  return useQuery({ ...stageMovesQuery(dealId ?? ''), enabled: !!dealId });
}
export function usePipeline() {
  return useQuery({
    queryKey: ['pipeline'],
    queryFn: async () => (await api.get<PipelineStage[]>('/deals/pipeline')).data,
  });
}

// ---- Tasks ----
export const tasksQuery = (params: { statusId?: string; assigneeId?: string } = {}) => ({
  queryKey: ['tasks', params] as const,
  queryFn: async () => (await api.get<Paginated<Task>>('/tasks', { params })).data,
});
export function useTasks(params: { statusId?: string; assigneeId?: string } = {}) {
  return useQuery(tasksQuery(params));
}

// ---- Contacts ----
export const contactsQuery = (params: { typeId?: string; personId?: string; dealId?: string } = {}) => ({
  queryKey: ['contacts', params] as const,
  queryFn: async () => (await api.get<Paginated<Contact>>('/contacts', { params })).data,
});
export function useContacts(params: { typeId?: string; personId?: string; dealId?: string } = {}) {
  return useQuery(contactsQuery(params));
}

// ---- Analysis behind the dashboard cards ----
export interface AnalyseData<R> {
  subject: 'people' | 'companies' | 'deals';
  rows: R[];
  total: number;
  /** True when there are more rows than were sent. */
  truncated: boolean;
  limit: number;
}

export function useAnalyse<R>(dataset: 'people' | 'companies' | 'deals', enabled = true) {
  return useQuery({
    queryKey: ['analyse', dataset],
    queryFn: async () => (await api.get<AnalyseData<R>>(`/analyse/${dataset}`)).data,
    enabled,
    // Always the current figures: a drill-down that disagrees with its card is worse than a slow one.
    staleTime: 0,
  });
}

// ---- Audit log ----
export interface AuditParams {
  entity?: string;
  recordId?: string;
  actorId?: string;
  action?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export function useAudit(params: AuditParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: ['audit', params],
    queryFn: async () => (await api.get<import('@/types').AuditPage>('/audit', { params })).data,
    enabled: options.enabled ?? true,
    // Always show what is true now, never a copy from earlier.
    staleTime: 0,
    placeholderData: (previous) => previous,
  });
}

export function useAuditFilters(enabled = true) {
  const entities = useQuery({
    queryKey: ['audit-entities'],
    queryFn: async () => (await api.get<{ value: string; label: string }[]>('/audit/entities')).data,
    enabled,
  });
  const actors = useQuery({
    queryKey: ['audit-actors'],
    queryFn: async () => (await api.get<{ id: string; name: string }[]>('/audit/actors')).data,
    enabled,
  });
  return { entities: entities.data ?? [], actors: actors.data ?? [] };
}

// ---- Users ----
export function useUsers() {
  return useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api.get<Paginated<User>>('/users')).data,
  });
}

// ---- Generic mutation helper ----
export function useInvalidate() {
  const qc = useQueryClient();
  // Anything that was saved or deleted is also a new line in the audit log.
  return (keys: string[]) => [...keys, 'audit', 'audit-actors', 'audit-entities'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

export { useMutation };

// ---- Schema / ERD ----
export function useErd() {
  return useQuery({
    queryKey: ['erd'],
    queryFn: async () => (await api.get<import('@/types').ErdResponse>('/schema/erd')).data,
    staleTime: Infinity,
  });
}

// ---- Schema editing ----
export function useSchemaCapabilities() {
  return useQuery({
    queryKey: ['schema-capabilities'],
    queryFn: async () =>
      (await api.get<import('@/types').SchemaCapabilities>('/schema/capabilities')).data,
    staleTime: Infinity,
  });
}

// ---- Reference data ----
// Readable by anyone signed in; forms use these to show their options.
export function useReferenceCatalog() {
  return useQuery({
    queryKey: ['reference-catalog'],
    queryFn: async () => (await api.get<ReferenceCatalog>('/reference/catalog')).data,
    staleTime: 60_000,
  });
}

export const referenceListQuery = (key: ReferenceListKey) => ({
  queryKey: ['reference', key] as const,
  queryFn: async () => (await api.get<ReferenceListResponse>(`/reference/${key}`)).data,
  staleTime: 60_000,
});
export function useReferenceList(key: ReferenceListKey, enabled = true) {
  return useQuery({ ...referenceListQuery(key), enabled });
}

/** Just the active values of a list, ready for a Select (forms shouldn't offer retired values). */
export function useActiveReferenceValues(key: ReferenceListKey) {
  const query = useReferenceList(key);
  const active = (query.data?.values ?? []).filter((v) => v.isActive);
  return { ...query, values: active };
}

/** Job-title suggestions for the free-text person title field. */
export function useTitleSuggestions(q: string) {
  return useQuery({
    queryKey: ['title-suggestions', q],
    queryFn: async () => (await api.get<string[]>('/people/meta/titles', { params: { q } })).data,
    enabled: q.trim().length > 0,
    staleTime: 30_000,
  });
}

/** Invalidate every reference query plus anything that embeds reference values. */
export function useInvalidateReference() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['reference'] });
    qc.invalidateQueries({ queryKey: ['reference-catalog'] });
    ['deals', 'pipeline', 'tasks', 'contacts', 'companies', 'companies-all', 'dashboard'].forEach((k) =>
      qc.invalidateQueries({ queryKey: [k] }),
    );
  };
}

// ---- Backups ----
export function useBackups() {
  return useQuery({
    queryKey: ['backups'],
    queryFn: async () =>
      (await api.get<{ backups: import('@/types').BackupInfo[]; status: import('@/types').BackupStatus }>('/backups')).data,
    // Refresh now and then so an automatic backup shows up without a reload.
    refetchInterval: 5 * 60 * 1000,
  });
}

// ---- Role profiles ----
export function useRoleProfiles(enabled = true) {
  return useQuery({
    queryKey: ['role-profiles'],
    queryFn: async () => (await api.get<import('@/types').RoleProfile[]>('/role-profiles')).data,
    enabled,
  });
}

export function usePermissionCatalog(enabled = true) {
  return useQuery({
    queryKey: ['permission-catalog'],
    queryFn: async () => (await api.get<import('@/types').PermissionCatalog>('/role-profiles/catalog')).data,
    staleTime: Infinity,
    enabled,
  });
}

// ---- Hierarchies ----
export interface HierarchyListParams {
  typeId?: string;
  subtypeId?: string;
}
export const hierarchiesQuery = (params: HierarchyListParams = {}) => ({
  queryKey: ['hierarchies', params] as const,
  queryFn: async () => (await api.get<import('@/types').Hierarchy[]>('/hierarchies', { params })).data,
});
export function useHierarchies(params: HierarchyListParams = {}) {
  return useQuery(hierarchiesQuery(params));
}
export function useHierarchy(id: string | undefined) {
  return useQuery({
    queryKey: ['hierarchy', id],
    queryFn: async () => (await api.get<import('@/types').HierarchyDetail>(`/hierarchies/${id}`)).data,
    enabled: !!id,
  });
}

/** Firms or people whose name matches what was typed, for picking one to place. Nothing until 1 character is typed. */
export function useNameSearch(kind: 'person' | 'company', search: string) {
  const term = search.trim();
  return useQuery({
    queryKey: ['name-search', kind, term],
    queryFn: async () => {
      const url = kind === 'person' ? '/people' : '/companies';
      const res = await api.get<Paginated<{ id: string; name?: string; firstName?: string; lastName?: string; companyId?: string | null }>>(url, {
        params: { search: term, limit: 20, fields: 'options' },
      });
      return res.data.data;
    },
    enabled: term.length > 0,
    staleTime: 30_000,
  });
}

// ---- Sample data ----
export interface TestDataStatus {
  keep: number;
  defaultKeep: number;
  maxKeep: number;
  /** Sample records currently in the database, by kind. */
  tracked: { companies: number; people: number; deals: number; contacts: number; tasks: number };
}
export interface RecentPreview {
  days: number;
  since: string;
  counts: { companies: number; people: number; deals: number; contacts: number; tasks: number; testUsers: number };
}
/** How many records "Delete recent records" would remove for this many days. */
export function useRecentPreview(days: number | null) {
  return useQuery({
    queryKey: ['test-data', 'recent', days],
    queryFn: async () => (await api.get<RecentPreview>('/setup/test-data/recent', { params: { days } })).data,
    enabled: days !== null,
  });
}
export function useTestDataStatus() {
  return useQuery({
    queryKey: ['test-data'],
    queryFn: async () => (await api.get<TestDataStatus>('/setup/test-data')).data,
  });
}
