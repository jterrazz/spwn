import type { Tone } from '@spwn/components/graphite';

import type { Image } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';

// invariant: an image is up to date, older than the one out, fetched, or absent; one nothing uses says so, and only
// when the source serves what uses it. One Spwn may not have made is never said well.
export function stateOf(image: Image): readonly [Tone, string] {
    switch (image.state) {
        case 'older': {
            return ['warn', 'Out of date'];
        }
        case 'fetching': {
            return ['busy', 'Fetching…'];
        }
        case 'interrupted': {
            return ['warn', 'Unfinished build'];
        }
        case 'absent': {
            return ['off', 'Not on this device'];
        }
        default: {
            if (image.unproved === true) {
                return ['warn', 'On this device, not proved'];
            }
            return servedOf(image.usedBy)?.length === 0
                ? ['off', 'Nothing uses it']
                : ['ok', 'On this device'];
        }
    }
}
