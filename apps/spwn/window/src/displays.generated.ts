import type { Display } from '@spwn/extension';

import { overview } from '../../../../core/machine/overview/display/overview.ts';
import { signins } from '../../../../extensions/accounts/display/signins.ts';
import { activity } from '../../../../extensions/activity/display/activity.ts';
import { storage } from '../../../../extensions/storage/display/storage.ts';

/** Every display this build draws, by the name a tab gives; written by `make skeleton-generate` from the list of the program. */
export const displays: Record<string, Display> = { activity, overview, signins, storage };
