'use client';

import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

export default function DashboardError({ retry }: { retry: () => void }) {
  return (
    <Empty className="dashboard" role="alert">
      <EmptyHeader>
        <EmptyTitle>Could not load the dashboard</EmptyTitle>
        <EmptyDescription>Check your connection and try again.</EmptyDescription>
      </EmptyHeader>
      <Button onClick={retry}>Try again</Button>
    </Empty>
  );
}
