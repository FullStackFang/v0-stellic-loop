'use client';

import { useEffect } from 'react';
import { LAST_HOME } from '@/lib/home/landing';

/** Notes this Home as the one last opened, so the next sign-in starts here (openspec organizer-hub, design D6). */
export function RememberHome({ address }: { address: string }) {
  useEffect(() => { document.cookie = `${LAST_HOME}=${address}; path=/; max-age=31536000; samesite=lax`; }, [address]);
  return null;
}
