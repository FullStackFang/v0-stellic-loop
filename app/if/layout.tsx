import type { ReactNode } from 'react';
import { SiteFrame } from '@/components/campus/site-frame';
import '../when/when.css';
import '../deal/deal.css';

// The page an invitation's buttons open (openspec im-in-if, design D11): in the deal page's own look.
export default function IfLayout({ children }: { children: ReactNode }) {
  return <SiteFrame lean>{children}</SiteFrame>;
}
