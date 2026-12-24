import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const stillNeeded = new Mode({
    code: 'plugins.still-needed',
    repair: 'name both in one `spwn plugins remove`, or remove first the plugin that needs the other',
    type: refused,
    when: 'a plugin that stays on the machine needs what the removal would take back, so nothing was removed',
});
