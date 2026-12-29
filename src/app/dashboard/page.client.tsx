'use client';

import { AnnouncementBanner, type AnnouncementBannerData } from '@/components/announcement-banner';
import { AnnouncementModal, type AnnouncementModalData } from '@/components/announcement-modal';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getTeamProjectsForUserAction } from '@/domain/source-project/source-project.actions';
import type { DashboardProject } from '@/domain/source-project/source-project.repository';
import { isAdminClient } from '@/lib/permissions-client';
import type { SessionUser } from '@/lib/session';
import { ArrowDown, Rocket, UserRound, Users } from 'lucide-react';
import { useState } from 'react';
import { Projects } from './projects';
import { QueueSkeleton } from './queue-skeleton';
import { buildTeamWork, sortWork, type AssignmentTeam, type WorkItem } from './work';
import { WorkQueue } from './work-queue';

interface DashboardClientProps {
  user: SessionUser;
  projects: DashboardProject[];
  mine: WorkItem[];
  deploy: WorkItem[];
  now: number;
  announcements: {
    banner: AnnouncementBannerData | null;
    modal: AnnouncementModalData | null;
  };
}

export default function DashboardClient({ user, projects, mine, deploy, now, announcements }: DashboardClientProps) {
  const [team, setTeam] = useState<{ items: WorkItem[]; teams: Map<string, AssignmentTeam> } | 'loading' | 'error'>();

  async function loadTeam() {
    setTeam('loading');
    try {
      const { projects, teams } = await getTeamProjectsForUserAction();
      setTeam({ items: buildTeamWork(projects), teams: new Map(teams.map((team) => [team.languageId, team])) });
    } catch {
      setTeam('error');
    }
  }

  function updateAssignment(updated: WorkItem) {
    setTeam((current) => {
      if (typeof current !== 'object') return current;
      const items = current.items.map((item) =>
        item.document.id === updated.document.id && item.language.id === updated.language.id ? updated : item,
      );
      return { ...current, items: sortWork(items) };
    });
  }

  return (
    <>
      {announcements.banner && <AnnouncementBanner announcement={announcements.banner} />}
      {announcements.modal && <AnnouncementModal announcement={announcements.modal} />}
      <div className="dashboard @container mx-auto flex w-full max-w-[90rem] flex-col gap-8 px-4 py-6 lg:px-6">
        <Tabs
          defaultValue="mine"
          className="gap-4"
          onValueChange={(view) => {
            if (view === 'team' && !team) void loadTeam();
          }}
        >
          <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-center @2xl:justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-balance">Work overview</h1>
              <Button
                variant="ghost"
                size="sm"
                className="@2xl:hidden"
                nativeButton={false}
                render={<a href="#projects" />}
              >
                Projects
                <ArrowDown data-icon="inline-end" />
              </Button>
            </div>
            <TabsList
              aria-label="Work view"
              className="h-auto w-full flex-wrap p-1 @sm:w-fit [&>button]:min-h-9 [&>button]:rounded-sm"
            >
              <TabsTrigger value="mine">
                <UserRound className="hidden @sm:block" /> My Work
              </TabsTrigger>
              <TabsTrigger value="team">
                <Users className="hidden @sm:block" /> Team
              </TabsTrigger>
              {deploy.length > 0 && (
                <TabsTrigger value="deploy">
                  <Rocket className="hidden @sm:block" />
                  <span>
                    <span className="hidden @sm:inline">Ready to deploy</span>
                    <span className="@sm:hidden">Deploy</span>
                  </span>
                  <Badge variant="secondary" className="rounded-sm tabular-nums">
                    {deploy.length}
                  </Badge>
                </TabsTrigger>
              )}
            </TabsList>
          </div>
          <TabsContent value="mine" keepMounted>
            <WorkQueue scope="mine" items={mine} userId={user.id} now={now} />
          </TabsContent>
          <TabsContent value="team" keepMounted={!!team}>
            {team === 'error' ? (
              <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-8 text-sm">
                Could not load team assignments.
                <Button variant="outline" onClick={loadTeam}>
                  Try again
                </Button>
              </div>
            ) : typeof team === 'object' ? (
              <WorkQueue
                scope="team"
                items={team.items}
                userId={user.id}
                now={now}
                assignments={{ teams: team.teams, onSaved: updateAssignment, reload: loadTeam }}
              />
            ) : (
              <QueueSkeleton />
            )}
          </TabsContent>
          {deploy.length > 0 && (
            <TabsContent value="deploy">
              <WorkQueue scope="deploy" items={deploy} userId={user.id} now={now} />
            </TabsContent>
          )}
        </Tabs>
        <Projects projects={projects} canCreate={isAdminClient(user)} />
      </div>
    </>
  );
}
