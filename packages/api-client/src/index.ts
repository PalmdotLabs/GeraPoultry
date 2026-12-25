import {
  apiErrorResponseSchema,
  financeResponseSchema,
  financeWriteResponseSchema,
  type FinanceQuery,
  type FinanceData,
  type BrokerWrite,
  type PostingChange,
  batchCheckResponseSchema,
  operationResponseSchema,
  type BatchCheck,
  type OperationView,
  type OperationData,
  createFarmSetupRecordResponseSchema,
  createFlockResponseSchema,
  createRoleResponseSchema,
  deleteRoleResponseSchema,
  eggStockResponseSchema,
  eggInventoryResponseSchema,
  flockStagesResponseSchema,
  type EggInventory,
  type FlockStages,
  eggSalesResponseSchema,
  expenseResponseSchema,
  feedFormulaResponseSchema,
  feedDistributionResponseSchema,
  feedMovementSetupResponseSchema,
  feedReturnAvailabilityResponseSchema,
  feedProductionResponseSchema,
  flockHealthResponseSchema,
  flockLiveCountsResponseSchema,
  flockVaccinationScheduleResponseSchema,
  getUserResponseSchema,
  henDayResponseSchema,
  inviteUserResponseSchema,
  ingredientPurchaseResponseSchema,
  listAuditEventsResponseSchema,
  listEggCollectionsResponseSchema,
  collectionFlocksResponseSchema,
  type CollectionFlock,
  listFeedProductionVersionsResponseSchema,
  listFarmSetupResponseSchema,
  listFlocksResponseSchema,
  listFlockMovementsResponseSchema,
  listRolesResponseSchema,
  listUsersResponseSchema,
  recordEggCollectionResponseSchema,
  recordFlockMortalityResponseSchema,
  recordFlockMovementResponseSchema,
  otherPurchasesResponseSchema,
  sessionResponseSchema,
  setUserActiveResponseSchema,
  setUserRolesResponseSchema,
  updateRoleResponseSchema,
  vaccineCatalogResponseSchema,
  type AuditEventList,
  type CreateFarmSetupRecordRequest,
  type CreateFlockRequest,
  type CreateRoleRequest,
  type CorrectExpenseAmountRequest,
  type CorrectMedicinePurchaseCostRequest,
  type DeleteRoleResult,
  type EggCollectionList,
  type EggStockRequest,
  type EggSalesRequest,
  type ExpenseRequest,
  type FeedFormulaRequest,
  type FeedDistributionRequest,
  type FeedMovementSetup,
  type FeedProductionRequest,
  type FeedProductionVersion,
  type FarmSetupKind,
  type FarmSetupRecord,
  type FlockList,
  type FlockHealthRequest,
  type FlockLiveCounts,
  type FlockMovementList,
  type FlockVaccinationSchedule,
  type HenDayQuery,
  type HenDayReport,
  type InviteUserRequest,
  type IngredientPurchaseRequest,
  type OtherPurchasesRequest,
  type RecordEggCollectionRequest,
  type RecordFlockMortalityRequest,
  type CorrectFlockMortalityRequest,
  type RecordFlockMovementRequest,
  type Role,
  type RoleList,
  type Session,
  type SetUserActiveRequest,
  type SetUserRolesRequest,
  type UpdateRoleRequest,
  type User,
  type UserList,
} from '@poultry/validation';

export type { Session } from '@poultry/validation';

import { ApiClientError } from './errors';
export {
  ApiClientError,
  type ApiClientErrorCode,
  type ApiClientErrorOptions,
} from './errors';

export interface CreateApiClientOptions {
  baseUrl?: string;
  getAccessToken?: () =>
    string | null | undefined | Promise<string | null | undefined>;
  fetch?: typeof fetch;
  credentials?: RequestCredentials;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

export type GetSessionOptions = RequestOptions;

export interface ListOptions extends RequestOptions {
  page?: number;
  perPage?: number;
}

export function financeUrl(query: FinanceQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (value !== undefined) params.set(key, String(value));
  return '/api/v1/finance?' + params.toString();
}
export interface ApiClient {
  getFinance(
    query: FinanceQuery,
    options?: RequestOptions,
  ): Promise<FinanceData>;
  saveFinance(
    input: BrokerWrite | PostingChange,
    options?: RequestOptions,
  ): Promise<string>;
  financePdf(
    query: FinanceQuery,
    options?: RequestOptions,
  ): Promise<Uint8Array>;
  getSession(options?: GetSessionOptions): Promise<Session>;
  listFeedMovementSetup(options?: ListOptions): Promise<FeedMovementSetup>;
  getFeedReturnAvailability(
    formulaId: string,
    shedId: string,
    options?: RequestOptions,
  ): Promise<{ quantityKg: string }>;
  recordFeedDistribution(
    input: FeedDistributionRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  getOperation(
    view: OperationView,
    options?: RequestOptions,
  ): Promise<OperationData>;
  checkBatch(
    input: Pick<FeedProductionRequest, 'formulaVersionId' | 'producedKg'>,
    options?: RequestOptions,
  ): Promise<BatchCheck>;
  recordFeedProduction(
    input: FeedProductionRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  listFeedProductionVersions(
    options?: ListOptions,
  ): Promise<FeedProductionVersion[]>;
  recordFeedFormula(
    input: FeedFormulaRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  recordExpense(
    input: ExpenseRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  correctExpenseAmount(
    input: CorrectExpenseAmountRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  listFlocks(options?: ListOptions): Promise<FlockList>;
  recordOtherPurchase(
    input: OtherPurchasesRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  correctMedicinePurchaseCost(
    input: CorrectMedicinePurchaseCostRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  recordIngredientPurchase(
    input: IngredientPurchaseRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  getFlockVaccinationSchedule(
    flockId: string,
    options?: RequestOptions,
  ): Promise<FlockVaccinationSchedule>;
  listVaccines(options?: RequestOptions): Promise<FarmSetupRecord[]>;
  recordFlockHealth(
    input: FlockHealthRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  listFlockMovements(
    flockId: string,
    options?: RequestOptions,
  ): Promise<FlockMovementList>;
  recordFlockMovement(
    flockId: string,
    input: RecordFlockMovementRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  getHenDayReport(
    flockId: string,
    query: HenDayQuery,
    options?: RequestOptions,
  ): Promise<HenDayReport>;
  listCollectionFlocks(options?: RequestOptions): Promise<CollectionFlock[]>;
  listEggCollections(options?: ListOptions): Promise<EggCollectionList>;
  recordEggSaleActivity(
    input: EggSalesRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  getEggInventory(
    view: 'stock' | 'setup',
    options?: RequestOptions,
  ): Promise<EggInventory>;
  listFlockStages(
    flockId: string,
    options?: RequestOptions,
  ): Promise<FlockStages>;
  recordEggStock(
    input: EggStockRequest,
    options?: RequestOptions,
  ): Promise<{ id: string } | { includeDirty: boolean }>;
  recordEggCollection(
    input: RecordEggCollectionRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  getFlockLiveCounts(
    flockId: string,
    options?: RequestOptions,
  ): Promise<FlockLiveCounts>;
  recordFlockMortality(
    flockId: string,
    input: RecordFlockMortalityRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  correctFlockMortality(
    flockId: string,
    input: CorrectFlockMortalityRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  createFlock(
    input: CreateFlockRequest,
    options?: RequestOptions,
  ): Promise<{ id: string }>;
  listPurchaseSuppliers(options?: ListOptions): Promise<FarmSetupRecord[]>;
  listFarmSetup(
    kind: FarmSetupKind,
    options?: RequestOptions,
  ): Promise<FarmSetupRecord[]>;
  createFarmSetupRecord(
    kind: FarmSetupKind,
    input: CreateFarmSetupRecordRequest,
    options?: RequestOptions,
  ): Promise<FarmSetupRecord>;
  listUsers(options?: ListOptions): Promise<UserList>;
  getUser(userId: string, options?: RequestOptions): Promise<User>;
  inviteUser(input: InviteUserRequest, options?: RequestOptions): Promise<User>;
  setUserActive(
    userId: string,
    input: SetUserActiveRequest,
    options?: RequestOptions,
  ): Promise<User>;
  setUserRoles(
    userId: string,
    input: SetUserRolesRequest,
    options?: RequestOptions,
  ): Promise<User>;
  listRoles(options?: RequestOptions): Promise<RoleList>;
  createRole(input: CreateRoleRequest, options?: RequestOptions): Promise<Role>;
  updateRole(
    roleId: string,
    input: UpdateRoleRequest,
    options?: RequestOptions,
  ): Promise<Role>;
  deleteRole(
    roleId: string,
    options?: RequestOptions,
  ): Promise<DeleteRoleResult>;
  listAuditEvents(options?: ListOptions): Promise<AuditEventList>;
}

const invalidResponse = (status: number) =>
  new ApiClientError({
    status,
    code: 'INVALID_RESPONSE',
    message: 'The server returned an invalid response.',
  });

const listPath = (path: string, page: number, perPage: number) =>
  `${path}?${new URLSearchParams({
    page: String(page),
    perPage: String(perPage),
  })}`;

export const createApiClient = ({
  baseUrl = '',
  getAccessToken,
  fetch: providedFetch,
  credentials,
}: CreateApiClientOptions = {}): ApiClient => {
  const request = async <ParsedResponse>(
    path: string,
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    signal: AbortSignal | undefined,
    parse: (payload: unknown, status: number) => ParsedResponse,
    body?: unknown,
  ): Promise<ParsedResponse> => {
    const headers = new Headers({ Accept: 'application/json' });
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    const fetchImplementation = providedFetch ?? globalThis.fetch;
    let response: Response;
    try {
      const accessToken = await getAccessToken?.();
      if (accessToken) {
        headers.set('Authorization', `Bearer ${accessToken}`);
      }
      response = await fetchImplementation(
        `${baseUrl.replace(/\/+$/, '')}${path}`,
        {
          method,
          headers,
          credentials,
          signal,
          body: body === undefined ? undefined : JSON.stringify(body),
        },
      );
    } catch {
      throw new ApiClientError({
        status: null,
        code: 'NETWORK_ERROR',
        message: 'The request could not be completed.',
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw invalidResponse(response.status);
    }

    if (!response.ok) {
      const result = apiErrorResponseSchema.safeParse(payload);
      if (!result.success) {
        throw invalidResponse(response.status);
      }
      const { code, message, requestId, issues } = result.data.error;
      throw new ApiClientError({
        status: response.status,
        code,
        message,
        requestId,
        issues,
      });
    }

    return parse(payload, response.status);
  };

  const parseUser = (payload: unknown, status: number) => {
    const result = getUserResponseSchema.safeParse(payload);
    if (!result.success) {
      throw invalidResponse(status);
    }
    return result.data.data.user;
  };

  const parseRole = (payload: unknown, status: number) => {
    const result = createRoleResponseSchema.safeParse(payload);
    if (!result.success) {
      throw invalidResponse(status);
    }
    return result.data.data.role;
  };

  return {
    getSession: ({ signal } = {}) =>
      request('/api/v1/session', 'GET', signal, (payload, status) => {
        const result = sessionResponseSchema.safeParse(payload);
        if (!result.success) {
          throw invalidResponse(status);
        }
        return result.data.data;
      }),

    listCollectionFlocks: ({ signal } = {}) =>
      request(
        '/api/v1/egg-collections/flocks',
        'GET',
        signal,
        (payload, status) => {
          const result = collectionFlocksResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    listEggCollections: ({ signal, page = 1, perPage = 50 } = {}) =>
      request(
        listPath('/api/v1/egg-collections', page, perPage),
        'GET',
        signal,
        (payload, status) => {
          const result = listEggCollectionsResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    recordEggCollection: (input, { signal } = {}) =>
      request(
        '/api/v1/egg-collections',
        'POST',
        signal,
        (payload, status) => {
          const result = recordEggCollectionResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    listFeedMovementSetup: ({ page = 1, perPage = 50, signal } = {}) =>
      request(
        listPath('/api/v1/feed-distribution', page, perPage),
        'GET',
        signal,
        (payload, status) => {
          const result = feedMovementSetupResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    getFeedReturnAvailability: (formulaId, shedId, { signal } = {}) =>
      request(
        `/api/v1/feed-distribution/return-availability?${new URLSearchParams({ formulaId, shedId })}`,
        'GET',
        signal,
        (payload, status) => {
          const result =
            feedReturnAvailabilityResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    recordFeedDistribution: (input, { signal } = {}) =>
      request(
        '/api/v1/feed-distribution',
        'POST',
        signal,
        (payload, status) => {
          const result = feedDistributionResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    listFeedProductionVersions: ({ page = 1, perPage = 50, signal } = {}) =>
      request(
        listPath('/api/v1/feed-production', page, perPage),
        'GET',
        signal,
        (payload, status) => {
          const result =
            listFeedProductionVersionsResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data.versions;
        },
      ),

    getFinance: (query, { signal } = {}) =>
      request(financeUrl(query), 'GET', signal, (body, status) => {
        const result = financeResponseSchema.safeParse(body);
        if (!result.success || result.data.data.view !== query.view)
          throw invalidResponse(status);
        return result.data.data;
      }),
    saveFinance: (input, { signal } = {}) =>
      request(
        input.action === 'posting'
          ? '/api/v1/admin-changes'
          : '/api/v1/finance',
        'POST',
        signal,
        (body, status) => {
          const result = financeWriteResponseSchema.safeParse(body);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),
    financePdf: async (query, { signal } = {}) => {
      const token = await getAccessToken?.();
      const headers = new Headers({ Accept: 'application/pdf' });
      if (token) headers.set('Authorization', 'Bearer ' + token);
      const response = await (providedFetch ?? globalThis.fetch)(
        baseUrl.replace(/\/+$/, '') + financeUrl({ ...query, pdf: 'yes' }),
        { signal, headers, credentials },
      );
      if (
        !response.ok ||
        !response.headers.get('content-type')?.startsWith('application/pdf')
      )
        throw invalidResponse(response.status);
      return new Uint8Array(await response.arrayBuffer());
    },
    getOperation: (view, { signal } = {}) =>
      request(
        '/api/v1/operations/' + encodeURIComponent(view),
        'GET',
        signal,
        (payload, status) => {
          const result = operationResponseSchema.safeParse(payload);
          if (!result.success || result.data.data.view !== view)
            throw invalidResponse(status);
          return result.data.data;
        },
      ),
    checkBatch: ({ formulaVersionId, producedKg }, { signal } = {}) =>
      request(
        '/api/v1/feed-production/preview?' +
          new URLSearchParams({ formulaVersionId, producedKg }),
        'GET',
        signal,
        (payload, status) => {
          const result = batchCheckResponseSchema.safeParse(payload);
          if (
            !result.success ||
            result.data.data.formulaVersionId !== formulaVersionId ||
            result.data.data.producedKg !== producedKg
          )
            throw invalidResponse(status);
          return result.data.data;
        },
      ),
    recordFeedProduction: (input, { signal } = {}) =>
      request(
        '/api/v1/feed-production',
        'POST',
        signal,
        (payload, status) => {
          const result = feedProductionResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    recordFeedFormula: (input, { signal } = {}) =>
      request(
        '/api/v1/feed-formulas',
        'POST',
        signal,
        (payload, status) => {
          const result = feedFormulaResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    recordExpense: (input, { signal } = {}) =>
      request(
        '/api/v1/expenses',
        'POST',
        signal,
        (payload, status) => {
          const result = expenseResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    correctExpenseAmount: (input, { signal } = {}) =>
      request(
        '/api/v1/expenses',
        'PATCH',
        signal,
        (payload, status) => {
          const result = expenseResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    recordEggSaleActivity: (input, { signal } = {}) =>
      request(
        '/api/v1/egg-sales',
        'POST',
        signal,
        (payload, status) => {
          const result = eggSalesResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    getEggInventory: (view, { signal } = {}) =>
      request(
        '/api/v1/egg-stock?view=' + view,
        'GET',
        signal,
        (payload, status) => {
          const result = eggInventoryResponseSchema.safeParse(payload);
          if (
            !result.success ||
            !!result.data.data.stock !== (view === 'stock')
          )
            throw invalidResponse(status);
          return result.data.data;
        },
      ),
    listFlockStages: (flockId, { signal } = {}) =>
      request(
        '/api/v1/flocks/' + encodeURIComponent(flockId) + '/stages',
        'GET',
        signal,
        (payload, status) => {
          const result = flockStagesResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data.stages;
        },
      ),
    recordEggStock: (input, { signal } = {}) =>
      request(
        '/api/v1/egg-stock',
        'POST',
        signal,
        (payload, status) => {
          const result = eggStockResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    recordOtherPurchase: (input, { signal } = {}) =>
      request(
        '/api/v1/other-purchases',
        'POST',
        signal,
        (payload, status) => {
          const result = otherPurchasesResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    correctMedicinePurchaseCost: (input, { signal } = {}) =>
      request(
        '/api/v1/other-purchases',
        'PATCH',
        signal,
        (payload, status) => {
          const result = otherPurchasesResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    recordIngredientPurchase: (input, { signal } = {}) =>
      request(
        '/api/v1/ingredient-purchases',
        'POST',
        signal,
        (payload, status) => {
          const result = ingredientPurchaseResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    getFlockVaccinationSchedule: (flockId, { signal } = {}) =>
      request(
        `/api/v1/flock-health?flockId=${encodeURIComponent(flockId)}`,
        'GET',
        signal,
        (payload, status) => {
          const result =
            flockVaccinationScheduleResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    listVaccines: ({ signal } = {}) =>
      request('/api/v1/flock-health', 'GET', signal, (payload, status) => {
        const result = vaccineCatalogResponseSchema.safeParse(payload);
        if (!result.success) throw invalidResponse(status);
        return result.data.data.vaccines;
      }),

    recordFlockHealth: (input, { signal } = {}) =>
      request(
        '/api/v1/flock-health',
        'POST',
        signal,
        (payload, status) => {
          const result = flockHealthResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    getHenDayReport: (flockId, query, { signal } = {}) => {
      const search = new URLSearchParams({
        shedId: query.shedId,
        date: query.date,
      });
      if (query.liveLayingHens !== undefined)
        search.set('liveLayingHens', String(query.liveLayingHens));
      return request(
        `/api/v1/flocks/${encodeURIComponent(flockId)}/hen-day?${search}`,
        'GET',
        signal,
        (payload, status) => {
          const result = henDayResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      );
    },

    listFlockMovements: (flockId, { signal } = {}) =>
      request(
        `/api/v1/flocks/${encodeURIComponent(flockId)}/movements`,
        'GET',
        signal,
        (payload, status) => {
          const result = listFlockMovementsResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    recordFlockMovement: (flockId, input, { signal } = {}) =>
      request(
        `/api/v1/flocks/${encodeURIComponent(flockId)}/movements`,
        'POST',
        signal,
        (payload, status) => {
          const result = recordFlockMovementResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    getFlockLiveCounts: (flockId, { signal } = {}) =>
      request(
        `/api/v1/flocks/${encodeURIComponent(flockId)}/live-counts`,
        'GET',
        signal,
        (payload, status) => {
          const result = flockLiveCountsResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    recordFlockMortality: (flockId, input, { signal } = {}) =>
      request(
        `/api/v1/flocks/${encodeURIComponent(flockId)}/mortality`,
        'POST',
        signal,
        (payload, status) => {
          const result = recordFlockMortalityResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    correctFlockMortality: (flockId, input, { signal } = {}) =>
      request(
        `/api/v1/flocks/${encodeURIComponent(flockId)}/mortality`,
        'PATCH',
        signal,
        (payload, status) => {
          const result = recordFlockMortalityResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    listFlocks: ({ signal, page = 1, perPage = 50 } = {}) =>
      request(
        listPath('/api/v1/flocks', page, perPage),
        'GET',
        signal,
        (payload, status) => {
          const result = listFlocksResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
      ),

    createFlock: (input, { signal } = {}) =>
      request(
        '/api/v1/flocks',
        'POST',
        signal,
        (payload, status) => {
          const result = createFlockResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data;
        },
        input,
      ),

    listPurchaseSuppliers: ({ page = 1, perPage = 50, signal } = {}) =>
      request(
        listPath('/api/v1/other-purchases/suppliers', page, perPage),
        'GET',
        signal,
        (payload, status) => {
          const result = listFarmSetupResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data.records;
        },
      ),

    listFarmSetup: (kind, { signal } = {}) =>
      request(
        `/api/v1/farm-setup/${kind}`,
        'GET',
        signal,
        (payload, status) => {
          const result = listFarmSetupResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data.records;
        },
      ),

    createFarmSetupRecord: (kind, input, { signal } = {}) =>
      request(
        `/api/v1/farm-setup/${kind}`,
        'POST',
        signal,
        (payload, status) => {
          const result = createFarmSetupRecordResponseSchema.safeParse(payload);
          if (!result.success) throw invalidResponse(status);
          return result.data.data.record;
        },
        input,
      ),

    listUsers: ({ signal, page = 1, perPage = 50 } = {}) =>
      request(
        listPath('/api/v1/users', page, perPage),
        'GET',
        signal,
        (payload, status) => {
          const result = listUsersResponseSchema.safeParse(payload);
          if (!result.success) {
            throw invalidResponse(status);
          }
          return result.data.data;
        },
      ),

    getUser: (userId, { signal } = {}) =>
      request(
        `/api/v1/users/${encodeURIComponent(userId)}`,
        'GET',
        signal,
        parseUser,
      ),

    inviteUser: (input, { signal } = {}) =>
      request(
        '/api/v1/users',
        'POST',
        signal,
        (payload, status) => {
          const result = inviteUserResponseSchema.safeParse(payload);
          if (!result.success) {
            throw invalidResponse(status);
          }
          return result.data.data.user;
        },
        input,
      ),

    setUserActive: (userId, input, { signal } = {}) =>
      request(
        `/api/v1/users/${encodeURIComponent(userId)}`,
        'PATCH',
        signal,
        (payload, status) => {
          const result = setUserActiveResponseSchema.safeParse(payload);
          if (!result.success) {
            throw invalidResponse(status);
          }
          return result.data.data.user;
        },
        input,
      ),

    setUserRoles: (userId, input, { signal } = {}) =>
      request(
        `/api/v1/users/${encodeURIComponent(userId)}/roles`,
        'PUT',
        signal,
        (payload, status) => {
          const result = setUserRolesResponseSchema.safeParse(payload);
          if (!result.success) {
            throw invalidResponse(status);
          }
          return result.data.data.user;
        },
        input,
      ),

    listRoles: ({ signal } = {}) =>
      request('/api/v1/roles', 'GET', signal, (payload, status) => {
        const result = listRolesResponseSchema.safeParse(payload);
        if (!result.success) {
          throw invalidResponse(status);
        }
        return result.data.data;
      }),

    createRole: (input, { signal } = {}) =>
      request('/api/v1/roles', 'POST', signal, parseRole, input),

    updateRole: (roleId, input, { signal } = {}) =>
      request(
        `/api/v1/roles/${encodeURIComponent(roleId)}`,
        'PATCH',
        signal,
        (payload, status) => {
          const result = updateRoleResponseSchema.safeParse(payload);
          if (!result.success) {
            throw invalidResponse(status);
          }
          return result.data.data.role;
        },
        input,
      ),

    deleteRole: (roleId, { signal } = {}) =>
      request(
        `/api/v1/roles/${encodeURIComponent(roleId)}`,
        'DELETE',
        signal,
        (payload, status) => {
          const result = deleteRoleResponseSchema.safeParse(payload);
          if (!result.success) {
            throw invalidResponse(status);
          }
          return result.data.data;
        },
      ),

    listAuditEvents: ({ signal, page = 1, perPage = 50 } = {}) =>
      request(
        listPath('/api/v1/audit-events', page, perPage),
        'GET',
        signal,
        (payload, status) => {
          const result = listAuditEventsResponseSchema.safeParse(payload);
          if (!result.success) {
            throw invalidResponse(status);
          }
          return result.data.data;
        },
      ),
  };
};
