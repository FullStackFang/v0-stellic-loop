import { PartWait } from '@/components/loading/page-wait';

// Moving between the pages here shows the app's one ticket under the bar, which is in the layout and stays. Without a
// loading file below that layout, a press waited with no ticket at all (openspec loop-loading-seats, design D3).
export default function Loading() {
  return <PartWait />;
}
