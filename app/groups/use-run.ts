'use client';

import { useState, useTransition } from 'react';
import type { PortalAction, PortalResult } from '@/components/emba/portal-types';

// The Members panels keep their own copy of this (app/groups/[namespace]/members-panel.tsx). The pages a group is run
// from (Money, Home, Tools) share this one.

export const idle: PortalResult = { status: 'idle', message: '' };
const fields = (values: Record<string, string>) => { const data = new FormData(); for (const [key, value] of Object.entries(values)) data.set(key, value); return data; };

/** Runs one server action at a time and keeps what it answered, for the one status line of a panel. */
export function useRun() {
  const [result, setResult] = useState<PortalResult>(idle);
  const [pending, start] = useTransition();
  const run = (action: PortalAction, values: Record<string, string>, said?: string) => start(async () => {
    const answer = await action(idle, fields(values));
    setResult(answer.status === 'success' && said ? { ...answer, message: said } : answer);
  });
  return { result, pending, run };
}
