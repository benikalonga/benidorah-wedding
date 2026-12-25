'use client';

import { useCallback, useEffect, useState } from 'react';
import Badge from '@/components/admin/ui/Badge';
import Button from '@/components/admin/ui/Button';
import Card from '@/components/admin/ui/Card';
import Skeleton from '@/components/admin/ui/Skeleton';
import { Table, Thead, Tbody, Tr, Th, Td } from '@/components/admin/ui/Table';

interface Visits {
  opened: { id: string; name: string; firstSeen: string; lastSeen: string; shared: number }[];
  notOpened: { id: string; name: string; phoneNumber: string }[];
  unknown: number;
}

const time = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const files = (n: number) => (n ? <Badge tone="green">{n} shared</Badge> : <Badge tone="neutral">Nothing yet</Badge>);

/** Who opened the link in the thank-you message, and who shared photos. */
export default function ShareVisits() {
  const [data, setData] = useState<Visits | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await fetch('/api/admin/logs/share');
      if (!res.ok) throw new Error(String(res.status));
      setData(await res.json());
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (failed)
    return (
      <div className="flex items-center gap-3 text-sm text-red-700" role="alert">
        Couldn&apos;t load the visits.
        <Button variant="outline" size="sm" onClick={load}>
          Try again
        </Button>
      </div>
    );
  if (!data) return <Skeleton className="h-40 w-full" />;

  const { opened, notOpened, unknown } = data;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-charcoal/70">
        Since the wedding: <b className="text-onyx">{opened.length}</b> {opened.length === 1 ? 'invitation' : 'invitations'} opened the photo page,{' '}
        <b className="text-onyx">{opened.filter((g) => g.shared).length}</b> shared something.
        {unknown > 0 && ` ${unknown} other ${unknown === 1 ? 'visitor' : 'visitors'} opened it without finding an invitation yet.`}
      </p>

      {opened.length > 0 && (
        <>
          <div className="hidden md:block">
            <Table>
              <Thead>
                <Tr>
                  <Th count={opened.length}>Guest</Th>
                  <Th>First opened</Th>
                  <Th>Last activity</Th>
                  <Th>Photos and videos</Th>
                </Tr>
              </Thead>
              <Tbody>
                {opened.map((g) => (
                  <Tr key={g.id}>
                    <Td className="font-medium">{g.name}</Td>
                    <Td className="whitespace-nowrap text-charcoal/60">{time(g.firstSeen)}</Td>
                    <Td className="whitespace-nowrap text-charcoal/60">{time(g.lastSeen)}</Td>
                    <Td>{files(g.shared)}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <div className="space-y-3 md:hidden">
            {opened.map((g) => (
              <Card key={g.id} padded={false} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-onyx">{g.name}</p>
                  {files(g.shared)}
                </div>
                <p className="mt-1 text-xs text-charcoal/60">Last activity {time(g.lastSeen)}</p>
              </Card>
            ))}
          </div>
        </>
      )}

      {notOpened.length > 0 && (
        <details className="rounded-2xl border border-onyx/10 bg-white p-4">
          <summary className="cursor-pointer text-sm font-medium text-onyx">Attending guests who haven&apos;t opened it yet ({notOpened.length})</summary>
          <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {notOpened.map((g) => (
              <li key={g.id} className="flex justify-between gap-3">
                <span className="text-onyx">{g.name}</span>
                <span className="text-charcoal/60">{g.phoneNumber}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
