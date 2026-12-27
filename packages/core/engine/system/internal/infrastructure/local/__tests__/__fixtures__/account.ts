import { rmSync } from 'node:fs';

import { realKernel } from '../../kernel.ts';
import { kernelDoor } from '../__setup__/door.ts';
import { temporaryFolder } from '../__setup__/temporary.ts';

// invariant: a program that writes, as JSON, the account the door answers for the user it runs as, in whatever
// environment it was started with.
const { door, state } = await kernelDoor(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
    temporaryFolder,
);
const told = await door.getpwuid();
rmSync(state, { force: true, recursive: true });
process.stdout.write(JSON.stringify(told));
