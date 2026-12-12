import { PageWait } from '@/components/loading/page-wait';

// Moving between the pages here shows the app's one ticket, with the bar the last page drew. Without a loading file
// below the layout, a press waited with no ticket at all (openspec loop-loading-seats, design D3).
export default function Loading() {
  return <PageWait />;
}
