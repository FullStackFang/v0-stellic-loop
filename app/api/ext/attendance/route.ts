import { db } from '@/lib/db';
import { handleAgent } from '@/lib/campus/agent-routes';

// The extension as the person's agent (openspec browser-agent-cross-service, design D4).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) { return handleAgent(db(), request, 'attendance'); }
