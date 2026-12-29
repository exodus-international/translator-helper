import { getVisibleAnnouncementsAction } from '@/domain/announcement/announcement.actions';
import {
  getApprovedVersionsAction,
  getWorkVersionsForUserAction,
} from '@/domain/document-version/document-version.actions';
import { getSourceProjectsForUserAction } from '@/domain/source-project/source-project.actions';
import { isUserOnboardedAction } from '@/domain/user/user.actions';
import { getCurrentUser } from '@/lib/session';
import { redirect } from 'next/navigation';
import DashboardClient from './page.client';
import { assignmentItem, sortWork } from './work';

export default async function DashboardPage() {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login');
  }

  const onboarded = await isUserOnboardedAction();
  if (!onboarded) {
    redirect('/onboarding/profile');
  }

  const [projects, workVersions, approvedVersions, announcements] = await Promise.all([
    getSourceProjectsForUserAction(),
    getWorkVersionsForUserAction(),
    getApprovedVersionsAction(),
    getVisibleAnnouncementsAction(),
  ]);

  return (
    <DashboardClient
      key={user.id}
      user={user}
      projects={projects}
      mine={sortWork(workVersions.map(assignmentItem), user.id)}
      deploy={approvedVersions.map(assignmentItem)}
      now={new Date().getTime()}
      announcements={announcements}
    />
  );
}
