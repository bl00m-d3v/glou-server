'use client';
import { useState, useSyncExternalStore } from 'react';
import { Info, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { isLegacyImage, NEW_IMAGE_API, NEW_IMAGE_WEB, NEW_REPOSITORY_URL } from '@shared/image-move';
import { glouKey, safeReadStorage, safeWriteStorage } from '@/lib/safe-storage';
import { PHONE_ICON_BUTTON } from './touchTarget';

/** Hidden until the browser tab is closed: sessionStorage, never localStorage. */
export const IMAGE_MOVE_DISMISSED_KEY = glouKey('imageMoveDismissed');

/** A one-line text link (16 px tall): its hit area grows to 44 px above and below, the banner keeps its height. */
const PHONE_LINK_Y = 'max-sm:relative max-sm:after:absolute max-sm:after:-inset-y-3.5 max-sm:after:inset-x-0 max-sm:after:content-[""]';

const noSubscription = () => () => {};

/**
 * The repository moves to the bl00m-d3v GitHub account, and the images with
 * it (shared/image-move.ts). An image published under the old name, which
 * gets no update after the move, tells everyone who opens the app where the
 * next versions are, on every page and on the sign-in page. It can be hidden
 * for the browser session, not for good.
 * NEXT_PUBLIC_GLOU_IMAGE is inlined at build time (web/Dockerfile, build
 * argument GLOU_IMAGE passed by docker-publish.yml); read in the render so
 * tests can set it.
 */
export function ImageMoveBanner() {
  const { t } = useTranslation();
  // Also kept in memory: with site data blocked the browser stores nothing.
  const [dismissedNow, setDismissedNow] = useState(false);
  // Browser storage, read on the client only (nothing on the server).
  const stored = useSyncExternalStore(noSubscription, () => safeReadStorage('session', IMAGE_MOVE_DISMISSED_KEY) === '1', () => false);
  if (!isLegacyImage(process.env.NEXT_PUBLIC_GLOU_IMAGE) || dismissedNow || stored) return null;
  return (
    <div role="status" className="print:hidden flex items-center gap-2 sm:gap-3 bg-primary-50 border-b border-primary-200 text-primary-700 pl-4 pr-2 md:px-6 py-1.5">
      <Info size={16} className="shrink-0" aria-hidden="true" />
      <p className="flex-1 min-w-0 text-xs sm:text-sm">
        {t('imageMove.message', { api: NEW_IMAGE_API, web: NEW_IMAGE_WEB })}
      </p>
      <a
        href={NEW_REPOSITORY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`shrink-0 text-xs sm:text-sm font-semibold underline underline-offset-2 hover:no-underline ${PHONE_LINK_Y}`}
      >
        {t('imageMove.link')}
      </a>
      <button
        type="button"
        aria-label={t('imageMove.dismiss')}
        title={t('imageMove.dismiss')}
        onClick={() => {
          safeWriteStorage('session', IMAGE_MOVE_DISMISSED_KEY, '1');
          setDismissedNow(true);
        }}
        className={`shrink-0 inline-flex items-center justify-center size-9 sm:size-7 rounded-full hover:bg-primary-100 ${PHONE_ICON_BUTTON} max-sm:relative`}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
