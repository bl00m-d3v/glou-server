import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

// CI: a change that only touches documentation runs neither tests nor builds.
const script = path.join(__dirname, '../../../scripts/ci-needs-tests.sh');
const needsTests = (...files: string[]) => execFileSync('bash', [script], { input: files.join('\n') }).toString().trim();

describe('scripts/ci-needs-tests.sh', () => {
  it('skips a change made of documentation only', () => {
    expect(needsTests('README.md', 'docs/wiki/EN/04-Cellar-Management.md', '.github/workflows/README.md', 'CHANGELOG.md', 'LICENSE')).toBe('false');
  });

  it.each([
    'api/src/app.ts',
    'api/release-notes/RELEASE_NOTES.en.md',
    'THIRD_PARTY_NOTICES.md',
    'docs/wiki/FR/06-Alertes-Apogee.md',
    '.github/workflows/docker-publish.yml',
    'docker-compose.yml',
  ])('runs for %s, even among documentation', (file) => {
    expect(needsTests('README.md', file)).toBe('true');
  });

  it('runs when the list of changed files is empty', () => {
    expect(needsTests()).toBe('true');
  });
});
