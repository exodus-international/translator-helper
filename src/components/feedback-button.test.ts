import assert from 'node:assert/strict';
import test from 'node:test';
import { bugReportUrl } from './feedback-button';

const ORIGIN = 'https://staging.example.org';

/** The page a bug report says it came from, as the service desk will read it. */
const reportedPage = (href: string) => new URL(href).searchParams.get('customfield_10043');
const page = (pathname: string) => reportedPage(bugReportUrl(pathname, ORIGIN));

test('the bug report carries the page URL with one slash after the host', () => {
  assert.equal(page('/documents'), `${ORIGIN}/documents`);
  assert.equal(page('/'), `${ORIGIN}/`);
  // An unencoded value would end at the "&" and report /documents/r.
  assert.equal(page('/documents/r&d'), `${ORIGIN}/documents/r&d`);
});

test('a path that already has two slashes, or none, still gives one', () => {
  assert.equal(page('//documents'), `${ORIGIN}/documents`);
  assert.equal(page('documents'), `${ORIGIN}/documents`);
});

test("the bug report names the environment's own origin from NEXT_PUBLIC_APP_URL", () => {
  const original = process.env.NEXT_PUBLIC_APP_URL;
  process.env.NEXT_PUBLIC_APP_URL = 'https://translate.example.org';
  try {
    assert.equal(reportedPage(bugReportUrl('/dashboard')), 'https://translate.example.org/dashboard');
  } finally {
    if (original === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = original;
  }
});

test('the page URL is one query value on the service-desk bug form', () => {
  const url = new URL(bugReportUrl('/documents/a&b', ORIGIN));
  assert.deepEqual([...url.searchParams.keys()], ['customfield_10043']);
  assert.equal(
    url.origin + url.pathname,
    'https://exodus90.atlassian.net/servicedesk/customer/portal/1/group/1/create/10009',
  );
});
