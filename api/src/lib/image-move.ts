import { isLegacyImage, NEW_IMAGE_API, NEW_IMAGE_WEB, NEW_REPOSITORY_URL } from '../../../shared/image-move';

/**
 * The warning an image published under the old name logs at start-up (see
 * shared/image-move.ts), or null. GLOU_IMAGE is set in the image by
 * api/Dockerfile from the build argument docker-publish.yml passes.
 */
export function imageMoveWarning(env: NodeJS.ProcessEnv): string | null {
  if (!isLegacyImage(env.GLOU_IMAGE)) return null;
  return `Glou is moving: next versions will only be published as ${NEW_IMAGE_API} and ${NEW_IMAGE_WEB}. `
    + 'Replace "jackthomasanderson" with "bl00m-d3v" in your docker-compose.yml to keep receiving updates. '
    + `See ${NEW_REPOSITORY_URL}`;
}
