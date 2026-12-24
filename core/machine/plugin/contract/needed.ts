import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const stillNeeded = new Mode({
    code: 'plugins.still-needed',
    repair: 'name both in one `spwn plugins remove`, or remove first the plugin that needs the other',
    type: refused,
    when: 'a plugin that stays on the machine needs what the removal would take back, so nothing was removed',
});

export const alreadyThere = new Mode({
    code: 'plugins.already-there',
    repair: 'move the file it names away, or remove it the way it was installed, then install again',
    type: refused,
    when: 'a command the plugin gives is already on the machine with no record of Spwn, so nothing was installed',
});
