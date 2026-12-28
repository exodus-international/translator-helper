import { DOCUMENT_STATUS_CONFIGS } from '@/constants/document-status';
import { VALID_TRANSITIONS } from '@/domain/document-version/document-version.transitions';
import { DocumentStatus } from '@/generated/prisma/enums';

export const DEPLOY_NOT_ALLOWED = "Only this language's manager or an administrator can deploy";

/**
 * Why a card cannot go to the column it was dropped in, or null when it can.
 *
 * The server decides again. This is here because the server reads a skipped
 * step as a stale page, which is the wrong thing to tell someone who dragged a
 * card too far.
 */
export function whyCardCannotMove(move: {
  /** Null when nobody has started the translation, so there is nothing to move. */
  from: DocumentStatus | null;
  to: DocumentStatus;
  canDeploy: boolean;
}): string | null {
  const { from, to, canDeploy } = move;
  if (!from) return 'This translation has not been started yet. Open the document to start it.';

  if ((to === DocumentStatus.DEPLOYED || from === DocumentStatus.DEPLOYED) && !canDeploy) return DEPLOY_NOT_ALLOWED;

  const allowed = VALID_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    const name = (status: DocumentStatus) => `"${DOCUMENT_STATUS_CONFIGS[status].name}"`;
    return `A document moves one step at a time. From ${name(from)} it can go to ${allowed.map(name).join(' or ')}.`;
  }
  return null;
}
