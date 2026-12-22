import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const unproved = new Mode({
    code: 'machine.unproved',
    repair: 'rename that guest with Tart first, to keep it; at a terminal or in the window, Spwn asks its name',
    type: refused,
    when: 'Spwn cannot tell whether it made the guest of this machine, so it deletes nothing until a person types its name for that',
});

export const strange = new Mode({
    code: 'machine.not-ours',
    repair: 'rename that guest, or delete it yourself, with Tart',
    type: refused,
    when: 'the guest of that name is not the one Spwn made for this machine, so nothing was deleted',
});
