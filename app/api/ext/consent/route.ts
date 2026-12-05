import { db } from '@/lib/db';
import { handleAgent } from '@/lib/campus/agent-routes';

// Whether the person agreed to the words at Connect (openspec browser-agent-cross-service, design D12).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) { return handleAgent(db(), request, 'consent'); }
