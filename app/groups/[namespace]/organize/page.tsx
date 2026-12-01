import { redirect } from 'next/navigation';
import { groupPath, type GroupRoute } from '@/lib/emba/group-path';

export const dynamic = 'force-dynamic';

// Organize became Home (openspec organizer-home, design D8): the old address still works and leads there. Home says
// who it is for, and holds the announcement form.
export default async function OrganizePage({ params }: { params: Promise<GroupRoute> }) {
  const route = await params;
  redirect(`${groupPath(route.namespace, route.slug)}/home`);
}
