import type { CodedPage } from '@spwn/extension';

import { overview } from '../../../../core/machine/overview/display/overview.ts';
import { activity } from '../../../../extensions/activity/display/activity.ts';

/** The body of every coded page this build draws, by the name its page gives; written by `make skeleton-generate` from the list of the program. */
export const pages: Record<string, CodedPage> = { activity, overview };
