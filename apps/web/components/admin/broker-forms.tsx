'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  brokerAmountSchema,
  brokerWriteSchema,
  type BrokerWrite,
} from '@poultry/validation';
import { afterPayment, balanceLabel } from '@poultry/validation/quantities';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { OperationForm } from './operation-form';
import { FormFieldLabel } from './form-layout';
import { adminApi } from './admin-api';

export function BrokerName({
  broker,
}: {
  broker?: { id: string; name: string };
}) {
  const router = useRouter();
  return (
    <OperationForm<BrokerWrite, string>
      label={broker ? 'Save name' : 'Add broker'}
      schema={brokerWriteSchema}
      submit={adminApi.saveFinance}
      makeRequest={(f) => ({
        action: 'broker',
        id: broker?.id,
        name: String(f.get('name')),
      })}
      onSaved={(id) => {
        if (!broker) router.push('/brokers?id=' + id);
      }}
    >
      <FormFieldLabel>
        Broker name
        <Input
          name="name"
          required
          maxLength={120}
          defaultValue={broker?.name}
        />
      </FormFieldLabel>
    </OperationForm>
  );
}
export function BrokerPayment({
  id,
  balance,
  today,
}: {
  id: string;
  balance: string;
  today: string;
}) {
  const [amount, setAmount] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const next = brokerAmountSchema.safeParse(amount).success
    ? afterPayment(balance, amount)
    : undefined;
  const advance = next?.startsWith('-');
  return (
    <OperationForm<BrokerWrite, string>
      label="Record broker payment"
      schema={brokerWriteSchema}
      submit={adminApi.saveFinance}
      disabled={!next || (advance && !confirmed)}
      savedMessage="Broker payment recorded."
      onSaved={() => {
        setAmount('');
        setConfirmed(false);
      }}
      makeRequest={(f, submissionId) => ({
        action: 'pay',
        brokerId: id,
        amount,
        paidOn: String(f.get('day')),
        remarks: String(f.get('remarks')),
        submissionId,
        ...(advance && confirmed ? { confirmedBalance: balance } : {}),
      })}
    >
      <DatePicker
        name="day"
        label="Payment date"
        defaultValue={today}
        required
      />
      <FormFieldLabel>
        Payment amount (₹)
        <Input
          name="amount"
          inputMode="decimal"
          required
          maxLength={40}
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setConfirmed(false);
          }}
        />
      </FormFieldLabel>
      <FormFieldLabel>
        Remarks (optional)
        <Input maxLength={500} name="remarks" />
      </FormFieldLabel>
      {next && (
        <div
          className="col-span-full grid gap-2 rounded-lg bg-muted p-3 text-sm"
          role="status"
        >
          <strong>After payment · {balanceLabel(next)}</strong>
          {advance && (
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Warning — payment exceeds the amount due. I confirm the advance
              will carry forward to future brokerage.
            </label>
          )}
        </div>
      )}
    </OperationForm>
  );
}
