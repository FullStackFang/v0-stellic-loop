import type { ReactNode } from 'react';
import { SiteFrame } from '@/components/campus/site-frame';
import '../when/when.css';
import '../book/book.css';
import './deal.css';

// A deal page wears the app's top bar and foot, and the pieces of Loopd When and group booking (ticket, boxes, fields).
export default function DealLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
