import { createMachine, settled, ubuntu } from '@spwn/emulate';

import { messageOf } from '../../../../src/refused.ts';
import { packageData } from '../../../__setup__/data.ts';

// invariant: run alone by `flooded.test.ts` under a host bound: a script that says for ever, whose starter let go of
// its output, is refused at its next word and ends, so this program exits 0; a model that spun on saying would hold
// the job queue for ever, and only the bound would end it.
const owner = { gid: 20, uid: 501, umask: 0o022 };
const machine = createMachine(ubuntu, { data: packageData() });
machine.lay(
    '/tmp/spwn-flooded',
    { floods: { file: "#!/bin/sh\nwhile :; do printf 'spwn '; done\nexit 0\n", mode: 0o755 } },
    owner,
);
const kernel = machine.process(owner);
const told = await kernel.spawn({
    args: [],
    environment: {},
    program: '/tmp/spwn-flooded/floods',
    session: true,
    streams: 'piped',
});
if ('errno' in told) {
    process.exit(2);
}
await told.value.output();
await told.value.close();
let ended = 'answered';
try {
    await told.value.exited;
} catch (error) {
    ended = messageOf(error);
}
settled();
process.exit(/^nobody has proven what a write to a stream its reader let go/u.test(ended) ? 0 : 1);
