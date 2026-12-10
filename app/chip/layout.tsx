import type { ReactNode } from 'react';
import { SiteFrame } from '@/components/campus/site-frame';
import './chip.css';

// Chip in (openspec chip-in): a group's open page wears the app's top bar and foot, like any shared link.
export default function ChipLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
