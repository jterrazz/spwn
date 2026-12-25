import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

// invariant: a build or a fetch is told as cancelled only when it put no image in place: one that had is answered done.
export const cancelled = new Mode({
    code: 'image.cancelled',
    repair: 'ask again when you want it',
    type: refused,
    when: 'it was cancelled before its image was in place: what it had made was removed, and an image already held under that name is as it was',
});

// value: a cancelled build or fetch of which a guest is still there, or may be: its subject names each.
export const cancelledLeft = new Mode({
    code: 'image.cancelled-left',
    repair: 'read what `spwn images list` says of that guest, then ask again',
    type: refused,
    when: 'it was cancelled before its image was in place, and a guest it made may remain; an image already held under that name is as it was',
});
