import { db } from '@/lib/db';
import { handleIf } from '@/lib/campus/ext';

// The card's Maybe and Can't (openspec im-in-if, design D10): the people to offer, saving the picks, Can't.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) { return handleIf(db(), request); }
export async function POST(request: Request) { return handleIf(db(), request); }
