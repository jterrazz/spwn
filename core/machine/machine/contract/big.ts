import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const tooBig = new Mode({
    code: 'machine.too-big',
    repair: 'send it with `scp`, which has no such limit and knows each machine by its name, or put it in a folder shared with the machine',
    type: refused,
    when: 'it is bigger than a copy carries, so nothing was copied',
});
