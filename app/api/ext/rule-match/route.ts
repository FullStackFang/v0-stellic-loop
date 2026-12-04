import { db } from '@/lib/db';
import { handlePanel } from '@/lib/campus/ext-panel';

// The Loopd extension's side panel (openspec events-across-cornell, design D9).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) { return handlePanel(db(), request, 'rule-match'); }
