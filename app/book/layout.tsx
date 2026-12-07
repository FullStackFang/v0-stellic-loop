import type { ReactNode } from 'react';
import { SiteFrame } from '@/components/campus/site-frame';
import '../when/when.css';
import './book.css';

// Group booking wears the app's top bar and foot, and Loopd When's pieces (ticket, panels, form fields).
export default function BookLayout({ children }: { children: ReactNode }) {
  return <SiteFrame>{children}</SiteFrame>;
}
