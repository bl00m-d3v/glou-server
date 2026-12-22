// The repository moves from the jackthomasanderson GitHub account to bl00m-d3v,
// and its images with it. The images still published under the old name tell
// their administrators to switch: a warning in the API logs at start-up and a
// banner in the web app. Import only from shared/.

/** Prefix of the images published before the move. They get no update after it. */
export const LEGACY_IMAGE_PREFIX = 'ghcr.io/jackthomasanderson/';

/** Where the images are published after the move. */
export const NEW_IMAGE_API = 'ghcr.io/bl00m-d3v/glou-server-api';
export const NEW_IMAGE_WEB = 'ghcr.io/bl00m-d3v/glou-server-web';

/** The repository after the move. */
export const NEW_REPOSITORY_URL = 'https://github.com/bl00m-d3v/glou-server';

/**
 * `image`: the name the image was published under, passed at build time by
 * .github/workflows/docker-publish.yml (build argument GLOU_IMAGE). Absent from
 * local, development and e2e builds, which therefore never announce the move;
 * images published under the new name do not either.
 */
export function isLegacyImage(image: string | undefined): boolean {
  return image?.trim().startsWith(LEGACY_IMAGE_PREFIX) ?? false;
}
