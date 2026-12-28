'use client';

import { actionErrorMessage } from '@/lib/action-error';
import { throwIfRefused } from '@/lib/action-refusal';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/page-header';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DocumentTypeSelect } from '@/components/document-form/document-type-select';
import { LabelsField } from '@/components/document-form/labels-field';
import { OriginalFilenameField } from '@/components/document-form/original-filename-field';
import { getContentFormat } from '@/components/document-form/content-format';
import { validateFilename } from '@/domain/document/validate-filename';
import { updateDocumentAction } from '@/domain/document/document.actions';
import { updateDocumentVersionAction } from '@/domain/document-version/document-version.actions';
import { capture } from '@/lib/analytics';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

interface EditDocumentClientProps {
  document: {
    id: string;
    title: string;
    slug: string;
    originalFilename: string | null;
    type: string | null;
    labels: string[];
    sourceProjectId: string | null;
    deadline: Date | null;
  };
  sourceVersion: {
    id: string;
    content: string;
  } | null;
  sourceProjects: Array<{
    id: string;
    name: string;
    _count: { documents: number };
  }>;
}

export default function EditDocumentClient({ document, sourceVersion, sourceProjects }: EditDocumentClientProps) {
  const router = useRouter();
  const [title, setTitle] = useState(document.title);
  const [originalFilename, setOriginalFilename] = useState(document.originalFilename || '');
  const [documentType, setDocumentType] = useState(document.type || '');
  const [sourceProjectId, setSourceProjectId] = useState(document.sourceProjectId || '');
  const [labels, setLabels] = useState<string[]>(document.labels || []);
  const [content, setContent] = useState(sourceVersion?.content || '');
  const [loading, setLoading] = useState(false);

  const filenameError = validateFilename(documentType, originalFilename);
  const contentFormat = getContentFormat(originalFilename);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Update document metadata
      await updateDocumentAction(document.id, {
        title,
        originalFilename: originalFilename || null,
        type: documentType || null,
        sourceProjectId: sourceProjectId || null,
        labels,
      });

      // Update source version content if we have one
      if (sourceVersion) {
        throwIfRefused(await updateDocumentVersionAction(sourceVersion.id, {
          content,
        }));
      }

      capture('document_updated', { document_id: document.id });

      toast.success('Document updated successfully');
      router.push('/documents');
      router.refresh();
    } catch (error: any) {
      console.error('Error updating document:', error);
      toast.error(actionErrorMessage(error, 'Failed to update document'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Edit Document"
        description={`Editing: ${document.title}`}
      />

      <div className="px-4 py-4">
        <Card className="p-4">
          <form onSubmit={handleSubmit}>
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="title">Title *</Label>
                  <Input
                    id="title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    placeholder="Document title"
                  />
                </div>
                <OriginalFilenameField
                  value={originalFilename}
                  onChange={setOriginalFilename}
                  documentType={documentType}
                  error={filenameError}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="sourceProject">Source Project</Label>
                  <Select
                    value={sourceProjectId || null}
                    onValueChange={(v) => setSourceProjectId(v ?? '')}
                    items={Object.fromEntries(sourceProjects.map((project) => [project.id, project.name]))}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select source project" />
                    </SelectTrigger>
                    <SelectContent>
                      {sourceProjects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          {project.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <DocumentTypeSelect value={documentType} onChange={setDocumentType} />
              </div>

              <LabelsField labels={labels} onChange={setLabels} />

              {sourceVersion && (
                <div>
                  <Label htmlFor="content">Source Content ({contentFormat})</Label>
                  <Textarea
                    id="content"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder={contentFormat === 'YAML' ? 'key: value' : '# Your markdown content here...'}
                    rows={15}
                    className="font-mono"
                  />
                </div>
              )}

              <div className="flex justify-between">
                <Button type="button" variant="outline" nativeButton={false} render={<Link href="/documents" />}>
                  Cancel
                </Button>
                <Button type="submit" disabled={loading || !title || !!filenameError}>
                  {loading ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
