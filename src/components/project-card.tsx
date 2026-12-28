import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import type { DashboardProject } from '@/domain/source-project/source-project.repository';
import { buildProjectPath } from '@/domain/source-project/source-project-url';
import { ArrowUpRight, FileText, Users } from 'lucide-react';
import Link from 'next/link';

export default function ProjectCard({ project }: { project: DashboardProject }) {
  const href = buildProjectPath(project.slug);
  const total = project.documents * project.languages.length;

  return (
    <Card className="relative gap-4 py-4">
      <CardHeader>
        <CardTitle>
          <Link
            href={href}
            className="group flex items-start justify-between gap-2 after:absolute after:inset-0 after:rounded-lg"
          >
            <bdi className="leading-snug wrap-anywhere group-hover:underline group-hover:underline-offset-4">
              {project.name}
            </bdi>
            <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </CardTitle>
        {project.description && (
          <CardDescription className="line-clamp-2 wrap-anywhere">{project.description}</CardDescription>
        )}
      </CardHeader>
      <CardContent className="mt-auto flex flex-col gap-2">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <FileText aria-hidden className="size-3.5" />
            {project.documents} {project.documents === 1 ? 'document' : 'documents'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users aria-hidden className="size-3.5" />
            {project.members} {project.members === 1 ? 'member' : 'members'}
          </span>
        </div>
        {total ? (
          <>
            <div className="flex items-center justify-between gap-2 text-sm tabular-nums">
              <span>
                {project.deployed} of {total} {total === 1 ? 'translation' : 'translations'} deployed
              </span>
              <span className="font-medium">{Math.round((project.deployed * 100) / total)}%</span>
            </div>
            <progress
              className="h-1.5 w-full overflow-hidden rounded-full bg-muted accent-hue-violet [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-hue-violet [&::-moz-progress-bar]:bg-hue-violet"
              aria-label={`Translations deployed for ${project.name}`}
              value={project.deployed}
              max={total}
            />
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {project.documents ? 'No translation languages yet' : 'No documents yet'}
          </p>
        )}
      </CardContent>
      {project.languages.length > 0 && (
        <CardFooter className="flex-wrap gap-1.5">
          {project.languages.map((language) => (
            <Badge
              key={language.id}
              variant="outline"
              className="relative h-auto min-h-7 max-w-full"
              render={<Link prefetch={false} href={`${href}?lang=${encodeURIComponent(language.code)}`} />}
            >
              <span className="wrap-anywhere whitespace-normal">{language.name}</span>
              <span className="sr-only">
                {' '}
                board for {project.name}, {language.members} {language.members === 1 ? 'member' : 'members'}
              </span>
            </Badge>
          ))}
        </CardFooter>
      )}
    </Card>
  );
}
