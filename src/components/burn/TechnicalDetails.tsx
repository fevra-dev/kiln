'use client';

import { Details } from '@/components/ui/Details';
import { Fact } from '@/components/ui/Fact';
import { linkClass } from '@/components/ui/TextLink';
import { downloadJson } from '@/lib/download-json';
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

function downloadReceipt(report: DryRunReport) {
  downloadJson(`teleburn-rehearsal-${Date.now()}.json`, { mode: 'dry-run', ...report });
}
