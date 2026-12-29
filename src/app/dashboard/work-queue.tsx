import { useActiveLanguage } from '@/components/analytics-project-group';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { capture } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import {
  CalendarClock,
  Check,
  ClipboardList,
  Clock3,
  Hourglass,
  Languages,
  PenLine,
  Search,
  UserRoundSearch,
  type LucideIcon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { resolveDeployLanguageFilter } from './deploy-language-filter';
import { DashboardSearch } from './search';
import {
  matchesFilter,
  matchesSearch,
  type AssignmentControls,
  type WorkFilter,
  type WorkItem,
  type WorkScope,
} from './work';
import { WorkList } from './work-list';

type Filter = { value: WorkFilter; label: string; icon: LucideIcon; tone: string };

const allWork: Filter = {
  value: 'all',
  label: 'All work',
  icon: ClipboardList,
  tone: 'text-foreground',
};
const translations: Filter = {
  value: 'translate',
  label: 'To translate',
  icon: PenLine,
  tone: 'text-hue-blue',
};
const reviews: Filter = { value: 'review', label: 'To review', icon: Clock3, tone: 'text-hue-amber' };
const waiting: Filter = {
  value: 'waiting',
  label: 'Waiting',
  icon: Hourglass,
  tone: 'text-hue-violet',
};
const unassigned: Filter = {
  value: 'unassigned',
  label: 'Unassigned',
  icon: UserRoundSearch,
  tone: 'text-hue-violet',
};
const filters: Record<WorkScope, Filter[]> = {
  mine: [allWork, translations, reviews, waiting],
  team: [{ ...allWork, label: 'All open' }, translations, reviews, unassigned],
  deploy: [allWork],
};
const deployKey = 'dashboard:deployLanguageFilter';

interface WorkQueueProps {
  assignments?: AssignmentControls;
  scope: WorkScope;
  items: WorkItem[];
  userId: string;
  now: number;
}

export function WorkQueue({ scope, items, userId, now, assignments }: WorkQueueProps) {
  const personalId = scope === 'mine' ? userId : undefined;
  const [filter, setFilter] = useState<WorkFilter>('all');
  const [query, setQuery] = useState('');
  const [lateOnly, setLateOnly] = useState(false);
  // Deploy is never the initial panel. Read its remembered language only
  // when the user opens it, after hydration.
  const [selected, setSelected] = useState(() => {
    if (scope === 'deploy' && typeof window !== 'undefined') {
      try {
        return localStorage.getItem(deployKey) ?? 'all';
      } catch {
        // Storage is optional in private browsing.
      }
    }
    return 'all';
  });

  const languages = useMemo(() => {
    const unique = new Map(items.map(({ language }) => [language.id, language]));
    return [...unique.values()].sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }, [items]);
  const languageId = resolveDeployLanguageFilter(selected, languages);
  const language = languages.find((entry) => entry.id === languageId);
  useActiveLanguage(language?.code, language?.name);

  function chooseLanguage(id: string) {
    setSelected(id);
    if (scope === 'deploy') {
      try {
        localStorage.setItem(deployKey, id);
      } catch {
        // The current selection still works without persistence.
      }
    }
    const selected = languages.find((entry) => entry.id === id);
    if (selected) capture('language_switched', { language: selected.code });
  }

  function clearFilters() {
    setQuery('');
    setLateOnly(false);
    setFilter('all');
    chooseLanguage('all');
  }

  const search = query.trim().toLowerCase();
  const matches = useMemo(() => {
    return items.filter(
      (item) => (languageId === 'all' || item.language.id === languageId) && (!search || matchesSearch(item, search)),
    );
  }, [items, languageId, search]);
  const overdue = matches.filter((item) => item.dueAt !== null && item.dueAt <= now);
  const rows = lateOnly ? overdue : matches;
  const groups = filters[scope].map((option) => ({
    ...option,
    items: option.value === 'all' ? rows : rows.filter((item) => matchesFilter(item, option.value, personalId)),
  }));
  const active = groups.find((group) => group.value === filter) ?? groups[0];
  const OverdueIcon = lateOnly ? Check : CalendarClock;

  if (items.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ClipboardList />
          </EmptyMedia>
          <EmptyTitle>{scope === 'mine' ? 'No active assignments' : 'No open translations or reviews'}</EmptyTitle>
          <EmptyDescription>
            {scope === 'mine'
              ? 'Open Team to find unassigned translations and reviews.'
              : 'Open a project below to see its languages and completed work.'}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const results =
    active.items.length > 0 ? (
      <WorkList
        key={JSON.stringify([languageId, search, lateOnly, filter])}
        items={active.items}
        assignments={assignments}
        scope={scope}
        userId={userId}
        now={now}
      />
    ) : (
      <Empty className="wrap-anywhere">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Search />
          </EmptyMedia>
          <EmptyTitle>{lateOnly ? 'No overdue work' : 'No matching work'}</EmptyTitle>
          <EmptyDescription>
            {search
              ? `No documents match “${query.trim()}” with these filters.`
              : 'Clear filters to see the rest of the queue.'}
          </EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" onClick={clearFilters}>
          Clear filters
        </Button>
      </Empty>
    );
  const queue = (
    <div className="rounded-xl border">
      <div className="flex flex-wrap items-center gap-2 p-3 @sm:px-4">
        <div className="w-full @2xl:me-auto @2xl:w-72">
          <DashboardSearch label="Search work or people" value={query} onChange={setQuery} />
        </div>
        {languages.length > 1 && (
          <Select
            value={languageId}
            onValueChange={(value) => chooseLanguage(value ?? 'all')}
            items={{ all: 'All languages', ...Object.fromEntries(languages.map((entry) => [entry.id, entry.name])) }}
          >
            <SelectTrigger aria-label="Filter by language" className="max-w-full @max-sm:px-2">
              <Languages aria-hidden className="hidden @sm:block" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end" className="motion-reduce:transition-none">
              <SelectGroup>
                <SelectItem value="all">All languages</SelectItem>
                {languages.map((entry) => (
                  <SelectItem key={entry.id} value={entry.id}>
                    {entry.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )}
        {scope !== 'deploy' && (
          <Button
            variant={lateOnly ? 'default' : 'outline'}
            className="@max-sm:gap-1 @max-sm:has-[>svg]:px-2"
            aria-pressed={lateOnly}
            onClick={() => setLateOnly(!lateOnly)}
          >
            <OverdueIcon data-icon="inline-start" />
            Overdue
            <Badge variant="secondary" className="rounded-sm tabular-nums @max-sm:px-1">
              {overdue.filter((item) => matchesFilter(item, filter, personalId)).length}
            </Badge>
          </Button>
        )}
      </div>
      <span role="status" className="sr-only">
        {active.items.length} matching {active.items.length === 1 ? 'task' : 'tasks'}
      </span>
      {scope === 'deploy' ? results : <TabsContent value={active.value}>{results}</TabsContent>}
    </div>
  );

  if (scope === 'deploy') return queue;

  return (
    <Tabs value={filter} onValueChange={(value) => setFilter(value as WorkFilter)} className="gap-4">
      <TabsList
        variant="line"
        aria-label="Filter work"
        className="grid h-auto w-full grid-cols-2 gap-x-3 gap-y-1 border-0 @2xl:grid-cols-4 @2xl:gap-x-4"
      >
        {groups.map(({ value, label, icon: Icon, tone, items }) => (
          <TabsTrigger
            key={value}
            value={value}
            className="mb-0 h-auto min-h-11 min-w-0 justify-start gap-2 rounded-t-md border-border px-2 py-2 hover:bg-muted/50 data-active:bg-muted data-active:font-semibold @sm:px-3 @3xl:min-h-13"
          >
            <Icon aria-hidden className={cn('hidden @sm:block @2xl:hidden @3xl:block', tone)} />
            <span className="text-start whitespace-normal">{label}</span>
            <span className="ms-auto text-lg leading-none font-semibold text-foreground tabular-nums @3xl:text-xl">
              {items.length}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
      {queue}
    </Tabs>
  );
}
