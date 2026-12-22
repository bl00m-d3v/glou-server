import { describe, it, expect } from 'vitest';
import { imageMoveWarning } from '../../src/lib/image-move';

// The images published under the old name announce the move in the logs; the others say nothing.
describe('imageMoveWarning', () => {
  it('warns in an image published under the old name', () => {
    const warning = imageMoveWarning({ GLOU_IMAGE: 'ghcr.io/jackthomasanderson/glou-server-api' });
    expect(warning).toContain('ghcr.io/bl00m-d3v/glou-server-api');
    expect(warning).toContain('ghcr.io/bl00m-d3v/glou-server-web');
    expect(warning).toContain('docker-compose.yml');
    expect(warning).toContain('https://github.com/bl00m-d3v/glou-server');
  });

  it('says nothing in an image published under the new name', () => {
    expect(imageMoveWarning({ GLOU_IMAGE: 'ghcr.io/bl00m-d3v/glou-server-api' })).toBeNull();
  });

  it('says nothing in a local, development or e2e build (no image name)', () => {
    expect(imageMoveWarning({})).toBeNull();
    expect(imageMoveWarning({ GLOU_IMAGE: '' })).toBeNull();
  });
});
