import { fstatSync, rmSync, writeFileSync } from 'node:fs';

import { realKernel, sessions } from '../../../../composition.ts';
import { kernelDoor } from '../../../../internal/infrastructure/local/__tests__/__setup__/door.ts';

// invariant: a program that writes to the file it is named the session the door finds it in, whatever its streams
// are, beside what the system says of it by other ways: its session as `ps` lists it, and the device of its stream of
// errors as `fstat` reads it.
const [, , answered = ''] = process.argv;
const kernel = realKernel((code) => process.exit(code));
const { door, state } = await kernelDoor(kernel);
const found = await sessions(kernel, door).here();
rmSync(state, { force: true, recursive: true });
const listed = Bun.spawn(['ps', '-o', 'sid=', '-p', String(process.pid)], { stdout: 'pipe' });
writeFileSync(
    answered,
    JSON.stringify({
        device: String(fstatSync(2).rdev),
        found: found === undefined ? null : { device: String(found.device), id: found.id },
        id: Number((await new Response(listed.stdout).text()).trim()),
    }),
);
kernel.self.exit(0);
