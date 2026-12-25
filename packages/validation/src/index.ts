import { dispatchTotal } from './quantities';
import { z } from 'zod';

const nonEmptyStringSchema = z.string().min(1);
const uuidSchema = z.string().uuid();
const isoTimestampSchema = z.iso.datetime({ offset: true });

export const roleSummarySchema = z.strictObject({
  code: nonEmptyStringSchema,
  name: nonEmptyStringSchema,
});

export const sessionContextSchema = z.strictObject({
  displayName: nonEmptyStringSchema,
  roles: z.array(roleSummarySchema),
  permissions: z.array(nonEmptyStringSchema),
});

export const apiErrorCodeSchema = z.enum([
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
]);

export const apiErrorIssueSchema = z.strictObject({
  path: z.array(z.union([z.string(), z.number()])),
  message: z.string(),
});

export const apiErrorBodySchema = z.strictObject({
  code: apiErrorCodeSchema,
  message: z.string(),
  requestId: z.string().uuid(),
  issues: z.array(apiErrorIssueSchema).optional(),
});

export const apiErrorResponseSchema = z.strictObject({
  error: apiErrorBodySchema,
});

export const apiResponseSchema = <DataSchema extends z.ZodType>(
  dataSchema: DataSchema,
) => z.strictObject({ data: dataSchema });

export const sessionSchema = z.strictObject({
  user: z.strictObject({
    id: uuidSchema,
    email: z.string().email().nullable(),
    displayName: nonEmptyStringSchema,
  }),
  roles: z.array(roleSummarySchema),
  permissions: z.array(nonEmptyStringSchema),
});

export const sessionResponseSchema = apiResponseSchema(sessionSchema);

export const administrativeUserRoleSchema = z.strictObject({
  id: uuidSchema,
  code: nonEmptyStringSchema,
  name: nonEmptyStringSchema,
});

export const userSchema = z.strictObject({
  id: uuidSchema,
  email: z.string().email().nullable(),
  displayName: nonEmptyStringSchema,
  isActive: z.boolean(),
  invitedAt: isoTimestampSchema.nullable(),
  emailConfirmedAt: isoTimestampSchema.nullable(),
  lastSignInAt: isoTimestampSchema.nullable(),
  createdAt: isoTimestampSchema,
  roles: z.array(administrativeUserRoleSchema),
});

export const permissionSchema = z.strictObject({
  id: uuidSchema,
  code: nonEmptyStringSchema,
  name: nonEmptyStringSchema,
  description: z.string(),
});

export const roleSchema = z.strictObject({
  id: uuidSchema,
  code: nonEmptyStringSchema,
  name: nonEmptyStringSchema,
  description: z.string(),
  isSystem: z.boolean(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  permissionIds: z.array(uuidSchema),
});

export const auditEventSchema = z.strictObject({
  id: z.number().int().nonnegative(),
  actorId: uuidSchema.nullable(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string().nullable(),
  requestId: uuidSchema.nullable(),
  occurredAt: isoTimestampSchema,
  metadata: z.record(z.string(), z.unknown()),
});

export const paginationQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(50),
});

export const listUsersQuerySchema = paginationQuerySchema;
export const listAuditEventsQuerySchema = paginationQuerySchema;

export const inviteUserRequestSchema = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).email(),
  displayName: z.string().trim().min(1).max(120),
});

export const setUserActiveRequestSchema = z.strictObject({
  isActive: z.boolean(),
});

export const setUserRolesRequestSchema = z.strictObject({
  roleIds: z.array(uuidSchema).max(50),
});

export const createRoleRequestSchema = z.strictObject({
  code: z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240),
  permissionIds: z.array(uuidSchema).max(50),
});

export const updateRoleRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().max(240),
  permissionIds: z.array(uuidSchema).max(50),
});

export const userListSchema = z.strictObject({
  users: z.array(userSchema),
  page: z.number().int().min(1),
  perPage: z.number().int().min(1).max(100),
  total: z.number().int().nonnegative(),
});

export const userResultSchema = z.strictObject({ user: userSchema });
export const listUsersResponseSchema = apiResponseSchema(userListSchema);
export const getUserResponseSchema = apiResponseSchema(userResultSchema);
export const inviteUserResponseSchema = getUserResponseSchema;
export const setUserActiveResponseSchema = getUserResponseSchema;
export const setUserRolesResponseSchema = getUserResponseSchema;

export const roleListSchema = z.strictObject({
  roles: z.array(roleSchema),
  permissions: z.array(permissionSchema),
});

export const roleResultSchema = z.strictObject({ role: roleSchema });
export const listRolesResponseSchema = apiResponseSchema(roleListSchema);
export const createRoleResponseSchema = apiResponseSchema(roleResultSchema);
export const updateRoleResponseSchema = createRoleResponseSchema;
export const deleteRoleResultSchema = z.strictObject({
  deleted: z.literal(true),
});
export const deleteRoleResponseSchema = apiResponseSchema(
  deleteRoleResultSchema,
);

export const auditEventListSchema = z.strictObject({
  events: z.array(auditEventSchema),
  page: z.number().int().min(1),
  perPage: z.number().int().min(1).max(100),
  total: z.number().int().nonnegative(),
});

export const listAuditEventsResponseSchema =
  apiResponseSchema(auditEventListSchema);

export type RoleSummary = z.infer<typeof roleSummarySchema>;
export type SessionContext = z.infer<typeof sessionContextSchema>;
export type Session = z.infer<typeof sessionSchema>;
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiErrorIssue = z.infer<typeof apiErrorIssueSchema>;
export type ApiErrorBody = z.infer<typeof apiErrorBodySchema>;
export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
export type AdministrativeUserRole = z.infer<
  typeof administrativeUserRoleSchema
>;
export type User = z.infer<typeof userSchema>;
export type Permission = z.infer<typeof permissionSchema>;
export type Role = z.infer<typeof roleSchema>;
export type AuditEvent = z.infer<typeof auditEventSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type ListAuditEventsQuery = z.infer<typeof listAuditEventsQuerySchema>;
export type InviteUserRequest = z.infer<typeof inviteUserRequestSchema>;
export type SetUserActiveRequest = z.infer<typeof setUserActiveRequestSchema>;
export type SetUserRolesRequest = z.infer<typeof setUserRolesRequestSchema>;
export type CreateRoleRequest = z.infer<typeof createRoleRequestSchema>;
export type UpdateRoleRequest = z.infer<typeof updateRoleRequestSchema>;
export type UserList = z.infer<typeof userListSchema>;
export type ListUsersResponse = z.infer<typeof listUsersResponseSchema>;
export type GetUserResponse = z.infer<typeof getUserResponseSchema>;
export type InviteUserResponse = z.infer<typeof inviteUserResponseSchema>;
export type SetUserActiveResponse = z.infer<typeof setUserActiveResponseSchema>;
export type SetUserRolesResponse = z.infer<typeof setUserRolesResponseSchema>;
export type RoleList = z.infer<typeof roleListSchema>;
export type ListRolesResponse = z.infer<typeof listRolesResponseSchema>;
export type CreateRoleResponse = z.infer<typeof createRoleResponseSchema>;
export type UpdateRoleResponse = z.infer<typeof updateRoleResponseSchema>;
export type DeleteRoleResult = z.infer<typeof deleteRoleResultSchema>;
export type DeleteRoleResponse = z.infer<typeof deleteRoleResponseSchema>;
export type AuditEventList = z.infer<typeof auditEventListSchema>;
export type ListAuditEventsResponse = z.infer<
  typeof listAuditEventsResponseSchema
>;

export const farmSetupKindSchema = z.enum(['sheds', 'breeds', 'egg-grades']);

export const createFarmSetupRecordRequestSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
});

export const farmSetupRecordSchema = z.strictObject({
  id: uuidSchema,
  name: nonEmptyStringSchema,
});

export const listFarmSetupResponseSchema = apiResponseSchema(
  z.strictObject({ records: z.array(farmSetupRecordSchema) }),
);

export const createFarmSetupRecordResponseSchema = apiResponseSchema(
  z.strictObject({ record: farmSetupRecordSchema }),
);

export type FarmSetupKind = z.infer<typeof farmSetupKindSchema>;
export type CreateFarmSetupRecordRequest = z.infer<
  typeof createFarmSetupRecordRequestSchema
>;
export type FarmSetupRecord = z.infer<typeof farmSetupRecordSchema>;

const operationalDateSchema = z.iso
  .date()
  .refine((date) => !date.startsWith('0000-'));
const pgIntegerMax = 2_147_483_647;
const birdCountSchema = z.number().int().min(1).max(pgIntegerMax);
const nonnegativePgIntegerSchema = z.number().int().min(0).max(pgIntegerMax);
const flockPlacementSchema = z.strictObject({
  shedId: uuidSchema.transform((id) => id.toLowerCase()),
  birdCount: birdCountSchema,
});

const exactNonnegativeDecimalSchema = z
  .string()
  .trim()
  .max(40)
  .regex(/^[0-9]+(?:\.[0-9]+)?$/);

const chickPurchaseFields = {
  supplierId: uuidSchema,
  purchasedOn: operationalDateSchema,
  purchaseCost: exactNonnegativeDecimalSchema,
};
const operationalLabelSchema = z.string().trim().min(1).max(120);

const flockArrivalFields = {
  batchCode: z.string().trim().min(1).max(120),
  breedId: uuidSchema,
  arrivalDate: operationalDateSchema,
  ageAtArrival: z.number().int().min(0).max(pgIntegerMax),
  ageUnit: z.enum(['days', 'weeks']),
  birdsHoused: birdCountSchema,
  placements: z.array(flockPlacementSchema).min(1),
};

export const createFlockRequestSchema = z
  .strictObject({
    ...flockArrivalFields,
    initialStage: operationalLabelSchema.optional(),
    submissionId: uuidSchema,
    purchase: z.strictObject(chickPurchaseFields).optional(),
  })
  .superRefine(({ placements, birdsHoused }, ctx) => {
    const shedIds = new Set(placements.map(({ shedId }) => shedId));
    if (shedIds.size !== placements.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['placements'],
        message: 'Each shed can appear only once.',
      });
    }
    if (
      placements.reduce((total, row) => total + row.birdCount, 0) !==
      birdsHoused
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['placements'],
        message: 'Allocate all housed birds.',
      });
    }
  });

export const createFlockResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

export const flockListSchema = z.strictObject({
  flocks: z.array(
    z.strictObject({
      id: uuidSchema,
      ...flockArrivalFields,
      placements: z
        .array(
          flockPlacementSchema.extend({
            birdCount: nonnegativePgIntegerSchema,
          }),
        )
        .min(1),
    }),
  ),
  page: z.number().int().min(1),
  perPage: z.number().int().min(1).max(100),
  total: z.number().int().nonnegative(),
});

export const listFlocksResponseSchema = apiResponseSchema(flockListSchema);

export type CreateFlockRequest = z.infer<typeof createFlockRequestSchema>;
export type FlockList = z.infer<typeof flockListSchema>;

export const recordFlockMortalityRequestSchema = z.strictObject({
  shedId: uuidSchema,
  recordedDate: operationalDateSchema,
  birdCount: birdCountSchema,
  remarks: z.string().trim().max(500).optional(),
  submissionId: uuidSchema,
});

export const recordFlockMortalityResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

export const correctFlockMortalityRequestSchema = z.strictObject({
  mortalityId: uuidSchema,
  expectedVersion: z.number().int().min(0).max(pgIntegerMax),
  birdCount: birdCountSchema,
  reason: z
    .string()
    .trim()
    .min(1, 'Enter a reason for the correction.')
    .max(500),
  submissionId: uuidSchema,
});
export type CorrectFlockMortalityRequest = z.infer<
  typeof correctFlockMortalityRequestSchema
>;

export const flockLiveCountsSchema = z.strictObject({
  flockId: uuidSchema,
  placements: z
    .array(
      z.strictObject({
        shedId: uuidSchema,
        initialBirdCount: nonnegativePgIntegerSchema,
        liveBirdCount: nonnegativePgIntegerSchema,
      }),
    )
    .min(1),
});

export const flockLiveCountsResponseSchema = apiResponseSchema(
  flockLiveCountsSchema,
);

export type RecordFlockMortalityRequest = z.infer<
  typeof recordFlockMortalityRequestSchema
>;
export type FlockLiveCounts = z.infer<typeof flockLiveCountsSchema>;

export const eggsPerTray = 30;

export function countCollectedEggs({
  trays,
  looseEggs,
}: {
  trays: number;
  looseEggs: number;
}) {
  return trays * eggsPerTray + looseEggs;
}

const eggQuantitySchema = z
  .strictObject({
    trays: z
      .number()
      .int()
      .min(0)
      .max(Math.floor(pgIntegerMax / eggsPerTray)),
    looseEggs: nonnegativePgIntegerSchema,
  })
  .refine((quantity) => countCollectedEggs(quantity) <= pgIntegerMax, {
    message: 'Trays and loose eggs exceed the supported egg count.',
  });

export const collectionFlocksSchema = z.array(
  z.strictObject({
    id: uuidSchema,
    batchCode: flockArrivalFields.batchCode,
    shedIds: z.array(uuidSchema).min(1),
  }),
);
export const collectionFlocksResponseSchema = apiResponseSchema(
  collectionFlocksSchema,
);
export type CollectionFlock = z.infer<typeof collectionFlocksSchema>[number];

// null means access or lookup is unavailable. Only a completed lookup
// can establish that the selected shed has no eligible Layers.
export function collectionFlocksForShed(
  flocks: CollectionFlock[] | null,
  shedId: string,
  flockId = '',
) {
  const choices =
    flocks?.filter((flock) => flock.shedIds.includes(shedId)) ?? [];
  return {
    choices,
    noLayers: !!shedId && flocks !== null && !choices.length,
    unavailableFlock:
      !!flockId && flockId !== 'shed' && !choices.some((f) => f.id === flockId),
  };
}

const eggCollectionDetails = {
  collectionDate: operationalDateSchema,
  shedId: uuidSchema,
  shift: z.string().trim().min(1).max(80),
  gradeId: uuidSchema,
};

export const recordEggCollectionRequestSchema = z.strictObject({
  ...eggCollectionDetails,
  flockId: uuidSchema.nullable().optional(),
  good: eggQuantitySchema,
  cracked: eggQuantitySchema,
  dirty: eggQuantitySchema,
  submissionId: uuidSchema,
});

export const recordEggCollectionResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

export const eggCollectionListSchema = z.strictObject({
  collections: z.array(
    z.strictObject({
      ...eggCollectionDetails,
      id: uuidSchema,
      flockId: uuidSchema.nullable(),
      goodEggCount: nonnegativePgIntegerSchema,
      crackedEggCount: nonnegativePgIntegerSchema,
      dirtyEggCount: nonnegativePgIntegerSchema,
      totalEggCount: z
        .number()
        .int()
        .min(0)
        .max(3 * pgIntegerMax),
    }),
  ),
  page: z.number().int().min(1),
  perPage: z.number().int().min(1).max(100),
  total: z.number().int().nonnegative(),
});

export const listEggCollectionsResponseSchema = apiResponseSchema(
  eggCollectionListSchema,
);

export type RecordEggCollectionRequest = z.infer<
  typeof recordEggCollectionRequestSchema
>;
export type EggCollectionList = z.infer<typeof eggCollectionListSchema>;

export const henDayQuerySchema = z.strictObject({
  shedId: uuidSchema,
  date: operationalDateSchema,
  liveLayingHens: nonnegativePgIntegerSchema.optional(),
});

export const henDayReportSchema = z.strictObject({
  flockId: uuidSchema,
  shedId: uuidSchema,
  date: operationalDateSchema,
  eggsLaid: z.number().int().nonnegative().nullable(),
  collectionCount: z.number().int().nonnegative(),
  liveLayingHens: nonnegativePgIntegerSchema.nullable(),
  ratePercent: z.number().nonnegative().nullable(),
});

export const henDayResponseSchema = apiResponseSchema(henDayReportSchema);
export type HenDayQuery = z.infer<typeof henDayQuerySchema>;
export type HenDayReport = z.infer<typeof henDayReportSchema>;

const flockMovementFields = {
  sourceShedId: uuidSchema.transform((id) => id.toLowerCase()),
  destinationShedId: uuidSchema.transform((id) => id.toLowerCase()),
  movementDate: operationalDateSchema,
  birdCount: birdCountSchema,
};
export const recordFlockMovementRequestSchema = z
  .strictObject({ ...flockMovementFields, submissionId: uuidSchema })
  .refine((input) => input.sourceShedId !== input.destinationShedId, {
    path: ['destinationShedId'],
    message: 'Choose a different destination shed.',
  });
export const recordFlockMovementResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);
export const flockMovementListSchema = z.strictObject({
  movements: z.array(
    z.strictObject({ id: uuidSchema, ...flockMovementFields }),
  ),
});
export const listFlockMovementsResponseSchema = apiResponseSchema(
  flockMovementListSchema,
);
export type RecordFlockMovementRequest = z.infer<
  typeof recordFlockMovementRequestSchema
>;
export type FlockMovementList = z.infer<typeof flockMovementListSchema>;

export const flockHealthRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('stage'),
    flockId: uuidSchema,
    stage: operationalLabelSchema,
    submissionId: uuidSchema,
  }),
  z.strictObject({
    action: z.literal('vaccine'),
    name: operationalLabelSchema,
  }),
  z.strictObject({
    action: z.literal('schedule'),
    vaccineId: uuidSchema,
    doseLabel: operationalLabelSchema,
    ageDays: nonnegativePgIntegerSchema,
  }),
  z.strictObject({
    action: z.literal('reminder'),
    scheduleId: uuidSchema,
    reminderDays: nonnegativePgIntegerSchema.optional(),
    recipientIds: z.array(uuidSchema),
  }),
  z.strictObject({
    action: z.literal('vaccination'),
    flockId: uuidSchema.optional(),
    shedId: uuidSchema.optional(),
    vaccineId: uuidSchema,
    scheduleId: uuidSchema.optional(),
    date: operationalDateSchema,
    remarks: z.string().trim().max(500).optional(),
    submissionId: uuidSchema,
  }),
]);
export type FlockHealthRequest = z.infer<typeof flockHealthRequestSchema>;
export const flockHealthResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

const flockVaccinationScheduleSchema = z.strictObject({
  asOf: operationalDateSchema,
  doses: z.array(
    z.strictObject({
      id: uuidSchema,
      vaccineId: uuidSchema,
      vaccineName: nonEmptyStringSchema,
      doseLabel: nonEmptyStringSchema,
      dueDate: operationalDateSchema.nullable(),
      vaccinationDate: operationalDateSchema.nullable(),
      reminderVisible: z.boolean(),
    }),
  ),
});
export const flockVaccinationScheduleResponseSchema = apiResponseSchema(
  flockVaccinationScheduleSchema,
);
export const vaccineCatalogResponseSchema = apiResponseSchema(
  z.strictObject({ vaccines: z.array(farmSetupRecordSchema) }),
);
export type FlockVaccinationSchedule = z.infer<
  typeof flockVaccinationScheduleSchema
>;

const positiveExactDecimalSchema = exactNonnegativeDecimalSchema.refine(
  (value) => /[1-9]/.test(value),
);
export const ingredientPurchaseRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('supplier'),
    name: operationalLabelSchema,
  }),
  z.strictObject({
    action: z.literal('ingredient'),
    name: operationalLabelSchema,
    thresholdKg: exactNonnegativeDecimalSchema.optional(),
  }),
  z
    .strictObject({
      action: z.literal('purchase'),
      ingredientId: uuidSchema,
      supplierId: uuidSchema,
      purchasedOn: operationalDateSchema,
      quantityKg: exactNonnegativeDecimalSchema.refine((value) =>
        /[1-9]/.test(value),
      ),
      purchaseCost: exactNonnegativeDecimalSchema.optional(),
      materialRate: exactNonnegativeDecimalSchema.optional(),
      brokerage: z
        .strictObject({
          brokerId: uuidSchema,
          method: z.enum(['fixed', 'kg', 'quintal', 'percent']),
          value: exactNonnegativeDecimalSchema,
        })
        .optional(),
      submissionId: uuidSchema,
    })
    .refine(
      (x) => (x.purchaseCost === undefined) !== (x.materialRate === undefined),
      'Enter a rate or a total material cost.',
    ),
]);
export type IngredientPurchaseRequest = z.infer<
  typeof ingredientPurchaseRequestSchema
>;
export const ingredientPurchaseResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

export const eggStockRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('create-storage-location'),
    name: operationalLabelSchema,
  }),
  z.strictObject({
    action: z.literal('update-storage-location'),
    locationId: uuidSchema,
    name: operationalLabelSchema,
    isActive: z.boolean(),
  }),
  z.strictObject({
    action: z.literal('storage'),
    locationId: uuidSchema,
    gradeId: uuidSchema,
    movedOn: operationalDateSchema,
    direction: z.enum(['store', 'recover']),
    eggCount: z.number().int().min(1).max(pgIntegerMax),
    dirtyOnly: z.boolean(),
    submissionId: uuidSchema,
  }),
  z.strictObject({ action: z.literal('settings'), includeDirty: z.boolean() }),
  z.strictObject({
    action: z.literal('purchase'),
    gradeId: uuidSchema,
    sourceName: operationalLabelSchema,
    purchasedOn: operationalDateSchema,
    eggCount: z.number().int().min(1).max(pgIntegerMax),
    purchaseCost: exactNonnegativeDecimalSchema,
    submissionId: uuidSchema,
  }),
]);
export type EggStockRequest = z.infer<typeof eggStockRequestSchema>;
const stockQuantity = z.string().regex(/^\d+$/);
export const eggInventorySchema = z.strictObject({
  grades: z.array(farmSetupRecordSchema),
  locations: z.array(farmSetupRecordSchema.extend({ active: z.boolean() })),
  includeDirty: z.boolean(),
  // Movement-only access receives setup, never a zero or estimated balance.
  stock: z
    .strictObject({
      totals: z.strictObject({
        farm: stockQuantity,
        cold: stockQuantity,
        sellable: stockQuantity,
      }),
      balances: z.array(
        z.strictObject({
          locationId: uuidSchema.nullable(),
          gradeId: uuidSchema,
          good: stockQuantity,
          dirty: stockQuantity,
          purchased: stockQuantity,
          physical: stockQuantity,
          counted: stockQuantity,
          sellable: stockQuantity,
        }),
      ),
      recent: z.array(
        z.strictObject({
          id: uuidSchema,
          locationId: uuidSchema,
          gradeId: uuidSchema,
          movedOn: operationalDateSchema,
          direction: z.enum(['store', 'recover']),
          eggs: z.number().int().min(1).max(pgIntegerMax),
          farm: nonnegativePgIntegerSchema,
          dirty: nonnegativePgIntegerSchema,
        }),
      ),
    })
    .nullable(),
});
export const eggInventoryResponseSchema = apiResponseSchema(eggInventorySchema);
export type EggInventory = z.infer<typeof eggInventorySchema>;
export const flockStagesResponseSchema = apiResponseSchema(
  z.strictObject({
    stages: z.array(
      z.strictObject({
        id: uuidSchema,
        stage: operationalLabelSchema,
        recordedAt: z.iso.datetime({ offset: true }),
      }),
    ),
  }),
);
export type FlockStages = z.infer<
  typeof flockStagesResponseSchema
>['data']['stages'];
export const eggStockResponseSchema = apiResponseSchema(
  z.union([
    z.strictObject({ id: uuidSchema }),
    z.strictObject({ includeDirty: z.boolean() }),
  ]),
);

export const expenseRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('category'),
    name: operationalLabelSchema,
  }),
  z.strictObject({
    action: z.literal('expense'),
    categoryId: uuidSchema,
    amount: exactNonnegativeDecimalSchema.refine((value) =>
      /[1-9]/.test(value),
    ),
    expenseDate: operationalDateSchema,
    paymentMethod: operationalLabelSchema,
    remarks: z.string().trim().max(500).optional(),
    submissionId: uuidSchema,
  }),
]);
export type ExpenseRequest = z.infer<typeof expenseRequestSchema>;
export const correctExpenseAmountRequestSchema = z.strictObject({
  expenseId: uuidSchema,
  expectedVersion: z.number().int().min(0).max(pgIntegerMax),
  amount: exactNonnegativeDecimalSchema.refine((value) => /[1-9]/.test(value)),
  reason: z
    .string()
    .trim()
    .min(1, 'Enter a reason for the correction.')
    .max(500),
  submissionId: uuidSchema,
});
export type CorrectExpenseAmountRequest = z.infer<
  typeof correctExpenseAmountRequestSchema
>;
export const expenseResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);
export const reportDateSchema = operationalDateSchema;

export const feedFormulaRequestSchema = z.strictObject({
  name: operationalLabelSchema,
  basisKg: positiveExactDecimalSchema,
  composition: z
    .array(
      z.strictObject({
        ingredientId: uuidSchema,
        quantityKg: positiveExactDecimalSchema,
      }),
    )
    .min(1),
  submissionId: uuidSchema,
});
export const feedFormulaCompositionSchema = z.array(
  z.strictObject({
    ingredientId: uuidSchema,
    ingredientName: operationalLabelSchema,
    quantityKg: positiveExactDecimalSchema,
  }),
);
export type FeedFormulaRequest = z.infer<typeof feedFormulaRequestSchema>;
export const feedFormulaResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

const feedProductionVersionSchema = farmSetupRecordSchema.extend({
  version: z.number().int().min(1).max(pgIntegerMax),
});
export type FeedProductionVersion = z.infer<typeof feedProductionVersionSchema>;
export const listFeedProductionVersionsResponseSchema = apiResponseSchema(
  z.strictObject({ versions: z.array(feedProductionVersionSchema) }),
);

export const feedProductionRequestSchema = z.strictObject({
  formulaVersionId: uuidSchema,
  producedOn: operationalDateSchema,
  producedKg: positiveExactDecimalSchema,
  submissionId: uuidSchema,
});
export type FeedProductionRequest = z.infer<typeof feedProductionRequestSchema>;

// Device-only, partially entered values. Posting always uses the strict request schema.
const movementFields = {
  formulaId: z.string(),
  shedId: z.string(),
  movedOn: z.string(),
  quantityKg: z.string(),
};
export const editableFarmSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('batch'),
    draft: z.strictObject({
      formulaVersionId: z.string(),
      producedOn: z.string(),
      producedKg: z.string(),
    }),
  }),
  z.strictObject({
    kind: z.literal('movement'),
    draft: z.strictObject({
      ...movementFields,
      direction: z.literal('transfer'),
    }),
  }),
  z.strictObject({
    kind: z.literal('returnFeed'),
    draft: z.strictObject({
      ...movementFields,
      direction: z.literal('return'),
    }),
  }),
  z.strictObject({
    kind: z.literal('arrival'),
    draft: z.strictObject({
      stage: z.enum(['', 'Chicks', 'Growers', 'Layers', 'Custom']),
      customStage: z.string(),
      batchCode: z.string(),
      breedId: z.string(),
      arrivalDate: z.string(),
      ageAtArrival: z.string(),
      ageUnit: z.enum(['days', 'weeks']),
      birdsHoused: z.string(),
      placements: z
        .array(
          z.strictObject({
            rowId: z.string(),
            shedId: z.string(),
            birdCount: z.string(),
          }),
        )
        .min(1),
      purchase: z
        .strictObject({
          supplierId: z.string(),
          purchasedOn: z.string(),
          purchaseCost: z.string(),
        })
        .optional(),
    }),
  }),
]);
export type EditableFarm = z.infer<typeof editableFarmSchema>;
export const feedProductionResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);
export const feedBatchIngredientSchema = z.array(
  z.strictObject({
    ingredientId: uuidSchema,
    ingredientName: operationalLabelSchema,
    quantityKg: z.string(),
    unitCost: z.string(),
    cost: z.string(),
  }),
);

const eggSaleFields = z.strictObject({
  action: z.literal('sale'),
  customerId: uuidSchema,
  gradeId: uuidSchema,
  soldOn: operationalDateSchema,
  dueOn: operationalDateSchema,
  terms: operationalLabelSchema,
  eggCount: z.number().int().min(1).max(pgIntegerMax),
  unitPrice: positiveExactDecimalSchema,
  submissionId: uuidSchema,
});
const eggSaleTrayCount = z.number().int().min(0).max(pgIntegerMax);

export const eggSalesRequestSchema = z.union([
  eggSaleFields
    .omit({ unitPrice: true })
    .extend({
      plasticTrayCount: eggSaleTrayCount,
      paperTrayCount: eggSaleTrayCount,
      rates: z.strictObject({
        plastic: positiveExactDecimalSchema.optional(),
        paper: positiveExactDecimalSchema.optional(),
        loose: positiveExactDecimalSchema.optional(),
      }),
    })
    .refine(
      (s) =>
        !!dispatchTotal(
          s.eggCount,
          s.plasticTrayCount,
          s.paperTrayCount,
          s.rates,
        ),
      'Match the full trays and enter a positive price for each egg group.',
    ),
  z.discriminatedUnion('action', [
    z.strictObject({
      action: z.literal('customer'),
      name: operationalLabelSchema,
    }),
    eggSaleFields.extend({
      plasticTrayCount: eggSaleTrayCount,
      paperTrayCount: eggSaleTrayCount,
    }),
    z.strictObject({
      action: z.literal('payment'),
      remarks: z.string().trim().max(500).optional(),
      saleId: uuidSchema,
      paidOn: operationalDateSchema,
      amount: positiveExactDecimalSchema.refine((amount) =>
        /^[0-9]+(?:\.[0-9]{1,2})?$/.test(amount),
      ),
      submissionId: uuidSchema,
    }),
    z.strictObject({
      action: z.literal('plasticTray'),
      customerId: uuidSchema,
      recordedOn: operationalDateSchema,
      kind: z.enum(['good', 'damaged', 'adjustment']),
      quantity: z.number().int().min(1).max(pgIntegerMax),
      submissionId: uuidSchema,
    }),
    z.strictObject({
      action: z.literal('paperPurchase'),
      supplierId: uuidSchema,
      purchasedOn: operationalDateSchema,
      quantity: z.number().int().min(1).max(pgIntegerMax),
      purchaseCost: exactNonnegativeDecimalSchema,
      submissionId: uuidSchema,
    }),
  ]),
  eggSaleFields.extend({
    trayType: z.enum(['plastic', 'paper']),
    trayCount: eggSaleTrayCount,
  }),
]);
export type EggSalesRequest = z.infer<typeof eggSalesRequestSchema>;
export const eggSalesResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

export const feedDistributionRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('movement'),
    formulaId: uuidSchema,
    shedId: uuidSchema,
    movedOn: operationalDateSchema,
    direction: z.enum(['transfer', 'return']),
    quantityKg: positiveExactDecimalSchema,
    submissionId: uuidSchema,
  }),
  z.strictObject({
    action: z.literal('sale'),
    customerId: uuidSchema,
    formulaId: uuidSchema,
    soldOn: operationalDateSchema,
    dueOn: operationalDateSchema,
    terms: operationalLabelSchema,
    quantityKg: positiveExactDecimalSchema,
    unitPrice: positiveExactDecimalSchema,
    submissionId: uuidSchema,
  }),
]);
export type FeedDistributionRequest = z.infer<
  typeof feedDistributionRequestSchema
>;
export const feedMovementSetupResponseSchema = apiResponseSchema(
  z.strictObject({
    formulas: z.array(farmSetupRecordSchema),
    sheds: z.array(farmSetupRecordSchema),
    millStock: z.array(
      z.strictObject({ id: uuidSchema, quantityKg: nonEmptyStringSchema }),
    ),
  }),
);
export type FeedMovementSetup = z.infer<
  typeof feedMovementSetupResponseSchema
>['data'];
export const feedReturnAvailabilityResponseSchema = apiResponseSchema(
  z.strictObject({ quantityKg: z.string().regex(/^\d+(?:\.\d+)?$/) }),
);
export const feedDistributionResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

export const otherPurchasesRequestSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('medicine'),
    name: operationalLabelSchema,
  }),
  z.strictObject({
    action: z.literal('medicinePurchase'),
    itemType: z.enum(['medicine', 'vaccine']),
    itemId: uuidSchema,
    ...chickPurchaseFields,
    quantity: positiveExactDecimalSchema.optional(),
    submissionId: uuidSchema,
  }),
  z.strictObject({
    action: z.literal('chickPurchase'),
    flockId: uuidSchema,
    ...chickPurchaseFields,
    submissionId: uuidSchema,
  }),
]);
export type OtherPurchasesRequest = z.infer<typeof otherPurchasesRequestSchema>;
export const correctMedicinePurchaseCostRequestSchema = z.strictObject({
  purchaseId: uuidSchema,
  expectedVersion: z.number().int().min(0).max(pgIntegerMax),
  purchaseCost: exactNonnegativeDecimalSchema,
  reason: z
    .string()
    .trim()
    .min(1, 'Enter a reason for the correction.')
    .max(500),
  submissionId: uuidSchema,
});
export type CorrectMedicinePurchaseCostRequest = z.infer<
  typeof correctMedicinePurchaseCostRequestSchema
>;
export const otherPurchasesResponseSchema = apiResponseSchema(
  z.strictObject({ id: uuidSchema }),
);

export const spendingRecordTypeSchema = z.enum([
  'ingredient',
  'medicine',
  'vaccine',
  'chick',
  'egg',
  'paper',
  'expense',
]);
export const spendingReportEntrySchema = z.strictObject({
  record_id: uuidSchema,
  record_type: spendingRecordTypeSchema,
  category_key: z.string(),
  category_name: z.string(),
  entry_date: operationalDateSchema,
  description: z.string(),
  supplier: z.string().nullable(),
  quantity: z.string().nullable(),
  amount: exactNonnegativeDecimalSchema,
  payment_method: z.string().nullable(),
  remarks: z.string().nullable(),
});
const numericText = z.string().regex(/^[0-9]+(?:\.[0-9]+)?$/);
export const batchCheckSchema = feedProductionRequestSchema.pick({
  formulaVersionId: true,
  producedKg: true,
});
export const batchCheckResponseSchema = apiResponseSchema(
  z.strictObject({
    formulaVersionId: uuidSchema,
    producedKg: numericText,
    basisKg: numericText,
    capacityKg: numericText.nullable(),
    rows: z
      .array(
        z.strictObject({
          ingredientId: uuidSchema,
          ingredientName: nonEmptyStringSchema,
          requiredKg: numericText,
          availableKg: numericText.optional(),
          capacityKg: numericText.optional(),
          shortageKg: numericText,
          short: z.boolean(),
        }),
      )
      .min(1),
    estimate: z
      .strictObject({ total_cost: numericText, cost_per_kg: numericText })
      .nullable(),
  }),
);
export type BatchCheck = z.infer<typeof batchCheckResponseSchema>['data'];
export const operationViewSchema = z.enum([
  'ingredient',
  'medicine',
  'vaccine',
  'paper',
  'eggPurchase',
  'eggSale',
  'feedSale',
  'payment',
  'tray',
  'expense',
  'ingredients',
  'production',
  'receivables',
  'trays',
  'expenses',
  'eggSales',
  'feedSales',
]);
export type OperationView = z.infer<typeof operationViewSchema>;
export const operationGrants: Record<OperationView, string> = {
  ingredient: 'purchases.create',
  medicine: 'purchases.create',
  vaccine: 'purchases.create',
  paper: 'purchases.create',
  eggPurchase: 'purchases.create',
  eggSale: 'eggs.sales.create',
  feedSale: 'feed.sales.create',
  payment: 'payments.create',
  tray: 'trays.create',
  expense: 'expenses.create',
  ingredients: 'purchases.read',
  production: 'feed.production.read',
  receivables: 'receivables.read',
  trays: 'trays.read',
  expenses: 'expenses.read',
  eggSales: 'eggs.sales.read',
  feedSales: 'feed.sales.read',
};

export const operationResponseSchema = apiResponseSchema(
  z.strictObject({
    view: operationViewSchema,
    brokers: z.array(farmSetupRecordSchema).optional(),
    items: z.array(
      farmSetupRecordSchema.extend({ available: numericText.optional() }),
    ),
    customers: z.array(farmSetupRecordSchema),
    prices: z.array(
      z.strictObject({
        customer: nonEmptyStringSchema,
        item: nonEmptyStringSchema,
        price: numericText,
        date: operationalDateSchema,
      }),
    ),
    records: z.array(
      z.strictObject({
        id: uuidSchema,
        title: nonEmptyStringSchema,
        detail: nonEmptyStringSchema,
        alert: z.boolean().optional(),
      }),
    ),
  }),
);
export type OperationData = z.infer<typeof operationResponseSchema>['data'];
const countText = z.string().regex(/^[0-9]+$/);
const eggProductionCounts = {
  good_egg_count: countText,
  cracked_egg_count: countText,
  dirty_egg_count: countText,
  total_egg_count: countText,
};
export const eggProductionReportSchema = z.strictObject({
  entries: z.array(
    z.strictObject({
      collection_date: reportDateSchema,
      shed_id: uuidSchema,
      shed_name: z.string(),
      grade_id: uuidSchema,
      grade_name: z.string(),
      ...eggProductionCounts,
    }),
  ),
  row_count: countText,
  ...eggProductionCounts,
});
export const flockMortalityReportSchema = z.strictObject({
  entries: z.array(
    z.strictObject({
      recorded_date: reportDateSchema,
      flock_id: uuidSchema,
      batch_code: z.string(),
      shed_id: uuidSchema,
      shed_name: z.string(),
      birds_lost: countText,
    }),
  ),
  row_count: countText,
  birds_lost: countText,
});
export const spendingReportSchema = z.strictObject({
  entries: z.array(spendingReportEntrySchema),
  categories: z.array(
    z.strictObject({
      category_key: z.string(),
      category_name: z.string(),
      amount: numericText,
      entry_count: countText,
    }),
  ),
  total_amount: numericText,
  entry_count: countText,
});
export type SpendingReportEntry = z.infer<typeof spendingReportEntrySchema>;

export const postingKinds = {
  customer_sales: 'Egg and feed sales',
  customer_payments: 'Customer payments',
  broker_payments: 'Broker payments',
  plastic_tray_activity: 'Plastic tray activity',
  paper_tray_purchases: 'Paper tray purchases',
  egg_purchases: 'Egg purchases',
  egg_storage_movements: 'Cold storage movements',
  egg_collections: 'Egg collections',
  flocks: 'Flock arrivals',
  flock_stages: 'Flock stages',
  flock_movements: 'Bird movements',
  flock_mortality: 'Mortality',
  vaccinations: 'Vaccinations',
  expenses: 'Expenses',
  medicine_purchases: 'Medicine and vaccine purchases',
  chick_purchases: 'Chick purchases',
  ingredient_purchases: 'Ingredient purchases',
  feed_batches: 'Feed batches',
  feed_shed_movements: 'Feed transfers and returns',
} as const;
export const postingKindSchema = z.enum(
  Object.keys(postingKinds) as [
    keyof typeof postingKinds,
    ...(keyof typeof postingKinds)[],
  ],
);
const postingSummary = z.object({
  kind: postingKindSchema,
  id: uuidSchema,
  booked: reportDateSchema,
  label: z.string(),
});
export const postingListSchema = z.object({
  count: z.int().nonnegative(),
  entries: z.array(
    postingSummary.extend({
      reason: z.string().nullable(),
      replacement: uuidSchema.nullable(),
      actor: z.string().nullable(),
      reversed_at: isoTimestampSchema.nullable(),
    }),
  ),
});
export const postingReviewSchema = z.object({
  brokerEffect: z
    .object({
      name: z.string().nullable(),
      balance: z.string().nullable(),
      charge: z.string(),
      paid: z.string(),
    })
    .optional(),
  token: z.string().regex(/^[0-9a-f]{64}$/),
  entries: z
    .array(postingSummary.extend({ layingCounts: z.int().nullable() }))
    .min(1),
  fields: z.record(z.string(), z.string()),
});
export type PostingReview = z.infer<typeof postingReviewSchema>;
export const adminChangeSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('posting'),
    id: uuidSchema,
    kind: postingKindSchema,
    token: postingReviewSchema.shape.token,
    reason: z.string().trim().min(1).max(500),
    submissionId: uuidSchema,
    fields: z
      .record(z.string().regex(/^[a-z_]+$/), z.string().max(500))
      .nullable(),
  }),
  z.strictObject({
    action: z.literal('hens'),
    flock: uuidSchema,
    shed: uuidSchema,
    date: reportDateSchema,
    hens: z.int().min(0).max(2147483647).nullable(),
    revision: z.int().nonnegative(),
    reason: z.string().trim().max(500),
  }),
]);
export const layReportSchema = z.object({
  choices: z.array(
    z.object({ flock: uuidSchema, shed: uuidSchema, label: z.string() }),
  ),
  count: z.int().optional(),
  missing: z.int().optional(),
  zero: z.int().optional(),
  noCollection: z.int().optional(),
  rate: z.string().nullable().optional(),
  entries: z
    .array(
      z.object({
        day: reportDateSchema,
        eggs: countText.nullable(),
        unassigned: countText.nullable(),
        hens: z.int().nullable(),
        revision: z.int(),
        rate: z.string().nullable(),
      }),
    )
    .optional(),
});
const activityRow = z.object({
  id: uuidSchema,
  day: reportDateSchema,
  customer: z.string(),
  kind: z.string(),
});
export const activityReportSchema = z.object({
  count: z.int(),
  choices: z.array(z.object({ id: uuidSchema, name: z.string() })),
  summary: z.array(z.string()),
  entries: z.array(
    z.union([
      activityRow.extend({
        sale_id: uuidSchema,
        remarks: z.string().nullish(),
        amount: numericText,
        due_on: reportDateSchema.nullable(),
        outstanding: numericText.nullable(),
      }),
      activityRow.extend({ plastic: z.int(), paper: z.int() }),
    ]),
  ),
});

export const brokerAmountSchema = positiveExactDecimalSchema.refine((v) =>
  /^\d+(\.\d{1,2})?$/.test(v),
);
export const brokerWriteSchema = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('broker'),
    id: uuidSchema.optional(),
    name: operationalLabelSchema,
  }),
  z.strictObject({
    action: z.literal('pay'),
    brokerId: uuidSchema,
    paidOn: operationalDateSchema,
    amount: brokerAmountSchema,
    remarks: z.string().trim().max(500).optional(),
    submissionId: uuidSchema,
    confirmedBalance: z
      .string()
      .regex(/^-?\d+(\.\d+)?$/)
      .optional(),
  }),
]);
export type BrokerWrite = z.infer<typeof brokerWriteSchema>;
export const brokerStatementSchema = z.object({
  name: z.string(),
  current: z.string(),
  opening: z.string(),
  closing: z.string(),
  charged: numericText,
  paid: numericText,
  count: z.int().nonnegative(),
  entries: z.array(
    z.object({
      id: uuidSchema,
      day: reportDateSchema,
      detail: z.string(),
      remarks: z.string().nullable(),
      amount: numericText,
      balance: z.string(),
      payment: z.boolean(),
    }),
  ),
});
export type BrokerStatement = z.infer<typeof brokerStatementSchema>;
export type SalesActivity = z.infer<typeof activityReportSchema>;
export const financeQuerySchema = z
  .strictObject({
    view: z.enum([
      'directory',
      'broker',
      'receivables',
      'sales',
      'ingredient',
      'changes',
      'review',
    ]),
    id: uuidSchema.optional(),
    from: reportDateSchema.optional(),
    to: reportDateSchema.optional(),
    offset: z.coerce.number().int().min(0).max(2147483647).default(0),
    kind: z
      .enum(['broker_payments', 'ingredient_purchases', 'customer_payments'])
      .optional(),
    history: z.literal('yes').optional(),
    pdf: z.literal('yes').optional(),
  })
  .refine(
    (q) =>
      q.view === 'directory' ||
      (q.view === 'review'
        ? q.id && q.kind
        : q.from &&
          q.to &&
          q.from <= q.to &&
          (q.view !== 'receivables' || (q.pdf && !q.id)) &&
          (q.view !== 'broker' || q.id) &&
          (q.view !== 'changes' || q.kind)),
  );
export type FinanceQuery = z.input<typeof financeQuerySchema>;
export type PostingChange = Extract<
  z.infer<typeof adminChangeSchema>,
  { action: 'posting' }
>;
export const financeDataSchema = z.discriminatedUnion('view', [
  z.object({
    view: z.literal('ingredient'),
    count: z.int(),
    entries: z.array(
      z.object({
        id: uuidSchema,
        purchased_on: reportDateSchema,
        ingredient: z.string(),
        supplier: z.string(),
        quantity_kg: numericText,
        material_cost: numericText,
        broker: z.string().nullable(),
        brokerage: numericText,
        purchase_cost: numericText,
      }),
    ),
  }),
  z.object({
    view: z.literal('directory'),
    brokers: z.array(farmSetupRecordSchema),
  }),
  z.object({ view: z.literal('broker'), statement: brokerStatementSchema }),
  z.object({ view: z.literal('sales'), sales: activityReportSchema }),
  z.object({ view: z.literal('changes'), list: postingListSchema }),
  z.object({ view: z.literal('review'), review: postingReviewSchema }),
]);
export type FinanceData = z.infer<typeof financeDataSchema>;
export const financeResponseSchema = apiResponseSchema(financeDataSchema);
export const financeWriteResponseSchema = apiResponseSchema(uuidSchema);
