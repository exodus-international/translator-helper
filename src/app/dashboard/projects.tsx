import ProjectCard from '@/components/project-card';
import {
  ProjectFormFields,
  isProjectFormComplete,
  toCreateProjectInput,
  useProjectForm,
} from '@/components/project-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { FieldGroup } from '@/components/ui/field';
import { createSourceProjectAction } from '@/domain/source-project/source-project.actions';
import type { DashboardProject } from '@/domain/source-project/source-project.repository';
import { capture } from '@/lib/analytics';
import { FolderOpen, Plus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { DashboardSearch } from './search';

function NewProject({ onCreated }: { onCreated: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { values, set, reset } = useProjectForm();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (next) capture('dialog_opened', { dialog: 'create_source_project' });
    else {
      reset();
      setError('');
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setCreating(true);
    setError('');
    try {
      await createSourceProjectAction(toCreateProjectInput(values));
      capture('source_project_created', { location: 'dashboard' });
      toast.success('Project created');
      onOpenChange(false);
      onCreated();
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not create the project.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button />}>
        <Plus data-icon="inline-start" />
        New Project
      </DialogTrigger>
      <DialogContent className="dashboard max-h-[90dvh] overflow-y-auto overscroll-contain motion-reduce:transition-none">
        <DialogHeader>
          <DialogTitle>Create New Project</DialogTitle>
        </DialogHeader>
        <form onSubmit={create}>
          <FieldGroup className="gap-4">
            <ProjectFormFields values={values} onChange={set} idPrefix="new-project" />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error} Check the project details and try again.
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={creating || !isProjectFormComplete(values)}>
                {creating ? 'Creating…' : 'Create Project'}
              </Button>
            </DialogFooter>
          </FieldGroup>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Projects({ projects, canCreate }: { projects: DashboardProject[]; canCreate: boolean }) {
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const filtered = projects.filter(
    (project) => project.name.toLowerCase().includes(search) || project.description?.toLowerCase().includes(search),
  );

  return (
    <section
      id="projects"
      aria-labelledby="projects-heading"
      tabIndex={-1}
      className="flex scroll-mt-16 flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="projects-heading" className="flex items-center gap-2 text-lg font-semibold">
          My Projects <Badge variant="secondary">{filtered.length}</Badge>
        </h2>
        <div className="flex w-full flex-wrap gap-2 @2xl:w-auto">
          {projects.length > 0 && (
            <div className="min-w-44 flex-1 @2xl:w-60">
              <DashboardSearch label="Search projects" value={query} onChange={setQuery} />
            </div>
          )}
          {canCreate && <NewProject onCreated={() => setQuery('')} />}
        </div>
      </div>
      <span role="status" className="sr-only">
        {search && `${filtered.length} matching projects`}
      </span>
      {filtered.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-4">
          {filtered.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      ) : (
        <Empty className="border wrap-anywhere">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderOpen />
            </EmptyMedia>
            <EmptyTitle>{search ? 'No matching projects' : 'No active projects'}</EmptyTitle>
            <EmptyDescription>
              {search
                ? `No projects match “${query.trim()}”.`
                : canCreate
                  ? 'Create a project to start translating documents.'
                  : 'Ask a project manager to add you to a language team.'}
            </EmptyDescription>
          </EmptyHeader>
          {search && (
            <Button variant="outline" onClick={() => setQuery('')}>
              Clear search
            </Button>
          )}
        </Empty>
      )}
    </section>
  );
}
