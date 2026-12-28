interface ManagerContact {
  name: string | null;
  email: string;
}

export const REVIEWER_ROLE_NEEDED = 'You need the Reviewer role in this language to add suggestions or comments.';

/** What someone below Reviewer reads when they try to add a suggestion, with who can change that. */
export function reviewerRoleNeededMessage(managers: ManagerContact[]): string {
  if (managers.length === 0) {
    return `${REVIEWER_ROLE_NEEDED} This language has no manager, so ask an administrator to change your role.`;
  }
  const contacts = managers.map(({ name, email }) => (name ? `${name} (${email})` : email));
  const who = managers.length === 1 ? "the language's manager" : "one of the language's managers";
  return `${REVIEWER_ROLE_NEEDED} Ask ${who} to change your role: ${contacts.join(', ')}.`;
}
