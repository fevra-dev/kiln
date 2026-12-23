'use client';

import type { FC, ReactNode } from 'react';
import { OverrideControls } from './OverrideControls';

interface BurnNoticeProps {
  label: string;
  title: string;
  confirmation: string;
  onAcknowledgedChange: (acknowledged: boolean) => void;
  children: ReactNode;
}

/** Something the burn does not undo. The user must accept it before going on. */
export const BurnNotice: FC<BurnNoticeProps> = ({
  label,
  title,
  confirmation,
  onAcknowledgedChange,
  children,
}) => (
  <section
    aria-label={label}
    className="p-4 text-sm"
    style={{ border: '1px solid #ff8c42', borderRadius: 4 }}
  >
    <div className="font-bold mb-2" style={{ color: '#ff8c42' }}>
      ⚠ {title}
    </div>
    {children}
    <OverrideControls
      kind="checkbox"
      label={confirmation}
      onAcknowledgedChange={onAcknowledgedChange}
    />
  </section>
);
