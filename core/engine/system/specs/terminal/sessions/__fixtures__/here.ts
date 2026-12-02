import { fstatSync, rmSync, writeFileSync } from 'node:fs';

import { realKernel, sessions } from '../../../../composition.ts';
import { kernelDoor } from '../../../../internal/infrastructure/local/__tests__/__setup__/door.ts';

// invariant: a program that writes to the file it is named two lines: the session the door finds it in, whatever its
// streams are, and the session the system says by other ways, its id as `ps` lists it and the device of its stream of
// errors as `fstat` reads it; `null` for none.
const [, , answered = ''] = process.argv;
const kernel = realKernel((code) => process.exit(code));
const { door, state } = await kernelDoor(kernel);
const found = await sessions(kernel, door).here();
rmSync(state, { force: true, recursive: true });
const listed = Bun.spawn(['ps', '-o', 'sid=', '-p', String(process.pid)], { stdout: 'pipe' });
const said = await new Response(listed.stdout).text();
const id = Number(said.trim());
writeFileSync(
    answered,
    [
        found === undefined ? 'null' : `${String(found.id)} ${String(found.device)}`,
        `${String(id)} ${String(fstatSync(2).rdev)}`,
    ].join('\n'),
);
kernel.self.exit(0);
