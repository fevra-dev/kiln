'use client';

import type { ReactNode } from 'react';
import { Details } from '@/components/ui/Details';
import { linkClass } from '@/components/ui/TextLink';
import type { DryRunReport } from '@/lib/dry-run';

export function TechnicalDetails({
  report,
  contentSha256,
}: {
  report: DryRunReport;
  contentSha256: string | null;
}) {
  return (
    <Details summary="Technical details">
      <dl className="flex flex-col gap-4">
        <Fact name="What you will sign">
          <ol>
            {report.instructions.map(({ programName, instructionName }, i) => (
              <li key={i}>
                {i + 1}. {instructionName} <span className="text-quiet">({programName})</span>
              </li>
            ))}
          </ol>
        </Fact>
        <Fact name="Compute units">{report.unitsConsumed.toLocaleString('en-US')}</Fact>
        {contentSha256 && <Fact name="SHA-256 of the inscription's content">{contentSha256}</Fact>}
        {report.logs.length > 0 && (
          <Fact name="Logs of the test">
            <pre className="whitespace-pre-wrap text-sm text-quiet">{report.logs.join('\n')}</pre>
          </Fact>
        )}
      </dl>
      <button type="button" onClick={() => downloadReceipt(report)} className={linkClass}>
        Download the test result
      </button>
    </Details>
  );
}

export function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-bold">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function downloadReceipt(report: DryRunReport) {
  const receipt = JSON.stringify({ mode: 'dry-run', ...report }, null, 2);
  const url = URL.createObjectURL(new Blob([receipt], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `teleburn-rehearsal-${Date.now()}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
