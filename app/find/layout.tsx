import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { CampusShell } from '@/components/campus/shell';

export const metadata: Metadata = { title: 'Find · Loopd', robots: { index: false } };

export default function FindLayout({ children }: { children: ReactNode }) {
  return <CampusShell>{children}</CampusShell>;
}
