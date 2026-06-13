import type { CommunicationContact } from "@workspace/db";

const VAR_RE = /\{\{\s*([\w.-]+)\s*\}\}/g;

/** Contact-shaped subset needed to resolve template placeholders. */
export type TemplateContact = Pick<
  CommunicationContact,
  "email" | "displayName" | "companyDomain" | "designation"
>;

function localPart(email: string): string {
  const at = email.indexOf("@");
  return at > 0 ? email.slice(0, at) : email;
}

function domainOf(contact: TemplateContact): string {
  if (contact.companyDomain && contact.companyDomain.trim()) {
    return contact.companyDomain.trim();
  }
  const at = contact.email.indexOf("@");
  return at >= 0 ? contact.email.slice(at + 1) : "";
}

/**
 * Resolve the set of known `{{placeholder}}` values from a contact's data.
 * Several common spellings (camelCase / snake_case / aliases) map to the same
 * underlying value so templates authored with any convention "just work".
 * Values that aren't available resolve to an empty string and are reported as
 * unresolved by `renderForContact`.
 */
export function resolveContactVars(
  contact: TemplateContact,
): Record<string, string> {
  const name = contact.displayName?.trim() || localPart(contact.email);
  const firstName = name.split(/\s+/)[0] || name;
  const domain = domainOf(contact);
  const title = contact.designation?.trim() || "";
  return {
    name,
    firstName,
    first_name: firstName,
    email: contact.email,
    company: domain,
    companyDomain: domain,
    company_domain: domain,
    domain,
    title,
    designation: title,
    role: title,
  };
}

/** Every distinct variable referenced by a template string. */
export function extractVariables(text: string): string[] {
  const set = new Set<string>();
  let m: RegExpExecArray | null;
  VAR_RE.lastIndex = 0;
  while ((m = VAR_RE.exec(text)) !== null) set.add(m[1]);
  return Array.from(set);
}

/**
 * Render a single template string against a resolved variable map. Resolved
 * (non-empty) variables are substituted; unresolved ones are left intact as
 * `{{var}}` so they stay visible in previews and the caller can flag them.
 */
function renderString(
  template: string,
  vars: Record<string, string>,
): { text: string; unresolved: string[] } {
  const unresolved = new Set<string>();
  const text = template.replace(VAR_RE, (_full, key: string) => {
    const value = vars[key];
    if (value == null || value === "") {
      unresolved.add(key);
      return `{{${key}}}`;
    }
    return value;
  });
  return { text, unresolved: Array.from(unresolved) };
}

export type RenderedTemplate = {
  subject: string;
  body: string;
  /** Variables referenced by the template that could not be filled. */
  unresolved: string[];
};

/**
 * Render a template's subject + body for a specific contact, auto-populating
 * known placeholders and returning the union of unresolved variables across
 * both fields.
 */
export function renderForContact(
  template: { subjectTemplate: string | null; bodyTemplate: string },
  contact: TemplateContact,
): RenderedTemplate {
  const vars = resolveContactVars(contact);
  const subject = renderString(template.subjectTemplate ?? "", vars);
  const body = renderString(template.bodyTemplate, vars);
  const unresolved = Array.from(
    new Set([...subject.unresolved, ...body.unresolved]),
  );
  return { subject: subject.text, body: body.text, unresolved };
}
