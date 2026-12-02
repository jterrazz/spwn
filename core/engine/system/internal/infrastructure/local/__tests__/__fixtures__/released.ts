import { mkdirSync, writeSync } from 'node:fs';
import { join } from 'node:path';

import { realKernel } from '../../kernel.ts';

// invariant: a process that takes the lock of a folder and listens in it, hands both to its kernel and exits; with
// `forget` it lets its first listener go itself and binds the name again without handing it over; with `probe` it
// only says whether the lock is free.
const [root = '', mode = 'exit'] = process.argv.slice(2);
const kernel = realKernel();
const carried = await kernel.boot.carried();
const doorPath = join(root, `door-${mode}`);
const written = await kernel.boot.openExclusive(doorPath, 0o600);
if ('errno' in carried || 'errno' in written) {
    throw new Error('the door could not be written');
}
await kernel.boot.write(written.value, carried.value.bytes, 0);
const told = await kernel.boot.load(written.value, doorPath);
await kernel.boot.close(written.value);
await kernel.boot.rm(doorPath);
if (!('door' in told)) {
    throw new Error('the door did not load');
}
const { door } = told;
const { constants } = door;
mkdirSync(join(root, 'place'), { mode: 0o700, recursive: true });
const folder = await kernel.boot.openFolder(join(root, 'place'));
if ('errno' in folder) {
    throw new Error('the place could not be opened');
}
const lock = await door.openat(
    folder.value,
    'lock',
    constants.O_RDWR + constants.O_CREAT + constants.O_NOFOLLOW,
    0o600,
);
if ('errno' in lock) {
    throw new Error('the lock could not be opened');
}
const taken = await door.flock(lock.value, constants.LOCK_EX + constants.LOCK_NB);
if (mode === 'probe') {
    process.stdout.write('errno' in taken ? 'busy\n' : 'free\n');
} else {
    const listened = await kernel.listen(folder.value, 's.sock', 0o600);
    if ('errno' in listened || 'errno' in taken) {
        throw new Error('the socket or the lock could not be taken');
    }
    const handle = { listener: listened.value };
    kernel.self.releaseAtExit(handle);
    kernel.self.releaseAtExit({ fd: lock.value });
    if (mode === 'forget') {
        listened.value.stop();
        await kernel.listen(folder.value, 's.sock', 0o600);
    }
    writeSync(1, 'taken\n');
    kernel.self.exit(7);
}
