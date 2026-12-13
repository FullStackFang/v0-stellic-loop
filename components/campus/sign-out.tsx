'use client';

import type { ReactNode } from 'react';
import { SignOutButton } from '@clerk/nextjs';

/** "Sign out", or whatever `children` say, and on to the front page, or to `to`. Rendered only where sign-in is set up (inside CampusShell's provider). */
export function SignOut({ className, children = 'Sign out', to = '/' }: { className?: string; children?: ReactNode; to?: string }) {
  return <SignOutButton redirectUrl={to}><button className={className}>{children}</button></SignOutButton>;
}
