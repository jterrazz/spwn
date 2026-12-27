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
// invariant: a guest is known to be Spwn's by the record written before its clone, so its delete is asked by the name said.
export const cancelledLeft = new Mode({
    code: 'image.cancelled-left',
    repair: 'run `spwn images delete <guest> --confirm <guest>` with the guest named; if Spwn did not make it, the refusal says the command that removes it. A record left alone goes when you ask again',
    type: refused,
    when: 'it was cancelled before its image was in place, and what is named here may remain; an image already held under that name is as it was',
});
