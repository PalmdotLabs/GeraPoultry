'use client';

import { createApiClient } from '@poultry/api-client';

export const roleApi = createApiClient({ credentials: 'same-origin' });
