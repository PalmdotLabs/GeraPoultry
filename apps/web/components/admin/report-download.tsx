'use client';

import { Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { ReportLink } from '@/lib/report-links';

export function ReportDownload({
  path,
  filters = {},
}: {
  path: ReportLink['href'];
  filters?: Record<string, string | undefined>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function download() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filters))
        if (value) params.set(key, value);
      const report = path.split('/').at(-1);
      const response = await fetch(
        '/api/reports/' + report + '/pdf?' + params,
        { cache: 'no-store' },
      );
      if (
        !response.ok ||
        response.headers
          .get('Content-Type')
          ?.split(';')[0]
          .trim()
          .toLowerCase() !== 'application/pdf'
      ) {
        setError(
          response.status === 401
            ? 'Sign in again to download this report.'
            : response.status === 403
              ? 'You no longer have access to this report.'
              : response.status === 400
                ? 'Check your filters and try again.'
                : 'Could not prepare the PDF. Try again.',
        );
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download =
        response.headers
          .get('Content-Disposition')
          ?.match(/filename="([^"]+)"/)?.[1] ??
        'demo-poultry-app-' + report + '.pdf';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setError(
        'Could not download the PDF. Check your connection and try again.',
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="grid justify-items-start gap-1">
      <Button
        type="button"
        variant="outline"
        onClick={download}
        disabled={pending}
        aria-busy={pending}
      >
        {pending ? (
          <LoaderCircle className="animate-spin" aria-hidden="true" />
        ) : (
          <Download aria-hidden="true" />
        )}
        {pending ? 'Preparing PDF…' : 'Download PDF'}
      </Button>
      {error && (
        <span role="alert" className="text-sm text-destructive">
          {error}
        </span>
      )}
    </div>
  );
}
