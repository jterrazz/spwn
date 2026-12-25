import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

// invariant: a build or a fetch is told as cancelled only when it put no image in place: one that had is answered done.
export const cancelled = new Mode({
    code: 'image.cancelled',
    repair: 'ask again when you want it',
    type: refused,
    when: 'it was cancelled before its image was in place: what it had made was removed, and an image already held under that name is as it was',
});

// value: a cancelled build or fetch of which a guest or a record is still there, or may be: its subject names each.
// invariant: a guest left before its record was written is in no list, so the way out is by the name said.
export const cancelledLeft = new Mode({
    code: 'image.cancelled-left',
    repair: 'run `spwn images delete <guest> --confirm <guest>` with the guest named, or `tart delete <guest>` if Spwn says it did not make it; a record left alone goes when you ask again',
    type: refused,
    when: 'it was cancelled before its image was in place, and what is named here may remain; an image already held under that name is as it was',
});
