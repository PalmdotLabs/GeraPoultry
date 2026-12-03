import { currentFarmDate } from '@/lib/server/report-date';
import { NextResponse } from 'next/server';
import {
  flockHealthRequestSchema,
  type FlockHealthRequest,
} from '@poultry/validation';
import {
  AdministrativeHttpError,
  adminResponseHeaders,
  handleApiError,
  mapRpcError,
  parseJsonBody,
  parseUuid,
  requireAdministrativeAccess,
  type AdministrativeContext,
} from '@/lib/server/admin-api';

const permissions = {
  stage: 'flocks.stage.create',
  vaccination: 'flocks.vaccination.create',
  vaccine: 'users.manage',
  schedule: 'users.manage',
  reminder: 'users.manage',
} satisfies Record<FlockHealthRequest['action'], string>;

function record(
  { supabase, requestId }: AdministrativeContext,
  input: FlockHealthRequest,
) {
  const p_request_id = requestId;
  switch (input.action) {
    case 'stage':
      return supabase.rpc('record_flock_stage', {
        p_flock_id: input.flockId,
        p_stage: input.stage,
        p_submission_id: input.submissionId,
        p_request_id,
      });
    case 'vaccine':
      return supabase.rpc('create_vaccine', {
        p_name: input.name,
        p_request_id,
      });
    case 'schedule':
      return supabase.rpc('create_vaccine_schedule', {
        p_vaccine_id: input.vaccineId,
        p_dose_label: input.doseLabel,
        p_age_days: input.ageDays,
        p_request_id,
      });
    case 'reminder':
      return supabase.rpc('set_vaccine_reminder', {
        p_schedule_id: input.scheduleId,
        p_reminder_days: input.reminderDays,
        p_recipient_ids: input.recipientIds,
        p_request_id,
      });
    case 'vaccination':
      return supabase.rpc('record_vaccination', {
        p_flock_id: input.flockId,
        p_shed_id: input.shedId,
        p_vaccine_id: input.vaccineId,
        p_schedule_id: input.scheduleId,
        p_vaccination_date: input.date,
        p_remarks: input.remarks,
        p_submission_id: input.submissionId,
        p_request_id,
      });
  }
}

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const { supabase } = await requireAdministrativeAccess(
      request,
      'flocks.read',
      { requestId },
    );
    const requestedFlock = new URL(request.url).searchParams.get('flockId');
    if (requestedFlock === null) {
      const { data: vaccines, error } = await supabase
        .from('vaccines')
        .select('id,name')
        .order('name');
      if (error) throw mapRpcError(error);
      return NextResponse.json(
        { data: { vaccines } },
        { headers: adminResponseHeaders },
      );
    }

    const flockId = parseUuid(requestedFlock);
    const asOf = currentFarmDate();
    const [flock, schedule] = await Promise.all([
      supabase.from('flocks').select('id').eq('id', flockId).maybeSingle(),
      supabase.rpc('get_flock_vaccine_schedule', {
        p_flock_id: flockId,
        p_as_of: asOf,
      }),
    ]);
    if (flock.error) throw mapRpcError(flock.error);
    if (!flock.data) {
      throw new AdministrativeHttpError(404, 'NOT_FOUND', 'Flock not found.');
    }
    if (schedule.error) throw mapRpcError(schedule.error);
    const doses = schedule.data.map((dose) => ({
      id: dose.id,
      vaccineId: dose.vaccine_id,
      vaccineName: dose.vaccine_name,
      doseLabel: dose.dose_label,
      dueDate: dose.due_date,
      vaccinationDate: dose.vaccination_date,
      reminderVisible: dose.reminder_visible,
    }));
    return NextResponse.json(
      { data: { asOf, doses } },
      { headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = crypto.randomUUID();
  try {
    const input = await parseJsonBody(request, flockHealthRequestSchema);
    const context = await requireAdministrativeAccess(
      request,
      permissions[input.action],
      {
        requestId,
        mutation: true,
      },
    );
    const { data: id, error } = await record(context, input);
    if (error?.code === 'P0409' || error?.code === '22023') {
      const conflict = error.code === 'P0409';
      throw new AdministrativeHttpError(
        conflict ? 409 : 400,
        conflict ? 'CONFLICT' : 'VALIDATION_ERROR',
        error.message,
      );
    }
    if (error) throw mapRpcError(error);
    if (!id) throw new Error('Flock health operation did not return an ID.');
    return NextResponse.json(
      { data: { id } },
      { status: 201, headers: adminResponseHeaders },
    );
  } catch (caught) {
    return handleApiError(caught, requestId);
  }
}
