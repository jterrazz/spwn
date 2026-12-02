import { createMachine, macos, settled, ubuntu } from '@spwn/emulate';

import { RefusedError, messageOf } from '../../../src/refused.ts';
import { packageData } from '../../__setup__/data.ts';

const owner = { gid: 20, uid: 501, umask: 0o022 };

// value: each system with the folder a run stands in, under its sticky temporary folder, and its O_TRUNC, a flag no
// kernel case names.
const systems = [
    { name: 'linux', root: '/tmp/spwn-r', sticky: '/tmp', system: ubuntu, truncate: 0o1000 },
    { name: 'darwin', root: '/private/tmp/spwn-r', sticky: '/private/tmp', system: macos, truncate: 0x4_00 },
] as const;

type System = (typeof systems)[number];

async function grounded(at: System) {
    const machine = createMachine(at.system, { data: packageData() });
    machine.lay(at.root, { file: { file: 'held' }, pipe: { fifo: true } }, owner);
    machine.lay(`${at.root}-door`, {}, owner);
    const kernel = machine.process(owner);
    const carried = await kernel.boot.carried();
    const written = await kernel.boot.openExclusive(`${at.root}-door/door`, 0o600);
    if ('errno' in carried || 'errno' in written) {
        throw new Error('the emulated door could not be written');
    }
    await kernel.boot.write(written.value, carried.value.bytes, 0);
    const told = await kernel.boot.load(written.value, `${at.root}-door/door`);
    const held = await kernel.boot.openFolder(at.root);
    const sticky = await kernel.boot.openFolder(at.sticky);
    if (!('door' in told) || 'errno' in held || 'errno' in sticky) {
        throw new Error('the emulated door did not load');
    }
    return { door: told.door, held: held.value, kernel, machine, sticky: sticky.value };
}

// value: how a call ended: refused with the emulator's sentence, thrown otherwise, or answered.
async function ending(call: () => Promise<unknown> | unknown): Promise<string> {
    try {
        await call();
        return 'answered';
    } catch (error) {
        const words = messageOf(error);
        return error instanceof RefusedError ? `refused: ${words}` : `thrown: ${words}`;
    }
}

const unprovenWords = /^refused: nobody has proven what a kernel answers to /u;

// invariant: what no kernel case has proven is refused with a sentence, never answered by guess: an open flag outside
// the named set, a name or a link text past the limits, a name Darwin folds otherwise than by ASCII, a trailing slash,
// the three high mode bits, a sticky folder's names, an owner foreign to the machine's one account, a pipe opened to
// wait.
describe('refused', () => {
    afterEach(settled);

    describe.each(systems)('$name', (at) => {
        test('an open flag outside the named set, a fourth access, or a folder made by an open is refused', async () => {
            // Given - a machine of the system, its door loaded
            const { door, held } = await grounded(at);
            const { O_CREAT, O_DIRECTORY, O_NOFOLLOW, O_NONBLOCK, O_RDWR, O_WRONLY } = door.constants;

            // Then - O_TRUNC by its number, the access O_WRONLY|O_RDWR, and O_CREAT|O_DIRECTORY are each refused
            expect([
                await ending(async () => await door.openat(held, 'file', O_WRONLY + at.truncate, 0)),
                await ending(async () => await door.openat(held, 'file', O_WRONLY + O_RDWR + O_NONBLOCK, 0)),
                await ending(
                    async () => await door.openat(held, 'made', O_CREAT + O_DIRECTORY + O_NOFOLLOW, 0o700),
                ),
            ]).toStrictEqual([
                expect.stringMatching(unprovenWords),
                expect.stringMatching(unprovenWords),
                expect.stringMatching(unprovenWords),
            ]);
        });

        test('a name past 255 bytes, a link text past 1023, and a lone surrogate are refused', async () => {
            // Given - a machine of the system, its door loaded
            const { door, held, kernel } = await grounded(at);

            // Then - each is refused, by the door and by the boot alike
            expect([
                await ending(async () => await door.mkdirat(held, 'n'.repeat(256), 0o700)),
                await ending(async () => await door.symlinkat(held, 'link', 't'.repeat(1024))),
                await ending(async () => await door.mkdirat(held, '\uD800', 0o700)),
                await ending(async () => await kernel.boot.mkdir(`${at.root}/${'n'.repeat(256)}`, 0o700)),
            ]).toStrictEqual(Array.from({ length: 4 }, () => expect.stringMatching(unprovenWords)));
        });

        test('a trailing slash is refused, never taken away', async () => {
            // Given - a machine of the system, its door loaded
            const { door, held, kernel } = await grounded(at);

            // Then - a path that ends in a slash is refused by the boot and the door
            expect([
                await ending(async () => await kernel.boot.mkdir(`${at.root}/made/`, 0o700)),
                await ending(async () => await kernel.boot.rm(`${at.root}/file/`)),
                await ending(async () => await kernel.boot.stat(`${at.root}/file/`)),
                await ending(async () => await door.fstatat(held, 'file/', 0)),
            ]).toStrictEqual(Array.from({ length: 4 }, () => expect.stringMatching(unprovenWords)));
        });

        test('the three high mode bits are refused wherever a mode is given', async () => {
            // Given - a machine of the system, its door loaded
            const { door, held, kernel, machine } = await grounded(at);
            const { O_CREAT, O_NOFOLLOW, O_WRONLY } = door.constants;

            // Then - sticky, set-group and set-user bits are each refused
            expect([
                await ending(async () => await door.mkdirat(held, 'sticky', 0o1700)),
                await ending(async () => await door.openat(held, 'made', O_WRONLY + O_CREAT + O_NOFOLLOW, 0o4600)),
                await ending(async () => await door.fchmodat(held, 'file', 0o2600)),
                await ending(async () => await kernel.boot.chmod(`${at.root}/file`, 0o1600)),
                await ending(async () => await kernel.boot.mkdir(`${at.root}/sticky`, 0o1700)),
                await ending(() => {
                    machine.lay(`${at.root}-more`, { sticky: { folder: {}, mode: 0o1777 } }, owner);
                }),
            ]).toStrictEqual(Array.from({ length: 6 }, () => expect.stringMatching(unprovenWords)));
        });

        test('a name of a sticky folder is neither taken away, renamed, replaced, nor followed as a link', async () => {
            // Given - a machine of the system, its door loaded, its temporary folder held and a link made in it
            const { door, kernel, sticky } = await grounded(at);
            const made = await ending(async () => await door.symlinkat(sticky, 'here', 'spwn-r'));

            // Then - the link is made, and nothing takes or follows a name of the sticky folder
            expect([
                made,
                await ending(async () => await door.unlinkat(sticky, 'here', 0)),
                await ending(async () => await door.renameat(sticky, 'spwn-r', 'moved', 0)),
                await ending(async () => await door.renameat(sticky, 'spwn-r-door', 'spwn-r', 0)),
                await ending(async () => await kernel.boot.rm(`${at.sticky}/here`)),
                await ending(async () => await kernel.boot.stat(`${at.sticky}/here/file`)),
            ]).toStrictEqual([
                'answered',
                ...Array.from({ length: 5 }, () => expect.stringMatching(unprovenWords)),
            ]);
        });

        test('an owner other than the account the machine laid for is refused, laid or as a process', async () => {
            // Given - a machine of the system, laid for one account
            const { machine } = await grounded(at);

            // Then - root and another user are refused as owners and as processes
            expect([
                await ending(() => {
                    machine.lay(`${at.root}-root`, {}, { uid: 0 });
                }),
                await ending(() => {
                    machine.lay(`${at.root}-other`, {}, { gid: 20, uid: 502 });
                }),
                await ending(() => machine.process({ uid: 0 })),
                await ending(() => machine.process({ gid: 20, uid: 502 })),
            ]).toStrictEqual(Array.from({ length: 4 }, () => expect.stringMatching(unprovenWords)));
        });

        test('an answer through a branch no kernel case names is refused with its branch, never given', async () => {
            // Given - a machine of the system, a pipe opened without waiting
            const { door, held, kernel } = await grounded(at);
            const { O_NONBLOCK, O_RDONLY } = door.constants;
            const pipe = await door.openat(held, 'pipe', O_RDONLY + O_NONBLOCK, 0);
            if ('errno' in pipe) {
                throw new Error('the pipe did not open');
            }

            // Then - a flush of the pipe, whose refusal no case names, is refused with its branch
            expect(await ending(async () => await kernel.boot.fsync(pipe.value))).toBe(
                `refused: nobody has proven what boot.fsync answers on ${at.name} here (boot.fsync/EINVAL): add a kernel case`,
            );
        });

        test('a pipe opened to wait for its other end is refused by the emulator, never thrown plainly', async () => {
            // Given - a machine of the system, its door loaded
            const { door, held } = await grounded(at);

            // Then - an open of the pipe without O_NONBLOCK is refused
            expect(await ending(async () => await door.openat(held, 'pipe', door.constants.O_RDONLY, 0))).toMatch(
                /^refused: /u,
            );
        });
    });

    test('on Darwin a name outside ASCII is refused, since its foldings are unproven', async () => {
        // Given - a machine of Darwin, its door loaded
        const { door, held } = await grounded(systems[1]);
        const names = ['é', 'é', 'STRASSE', 'straße', 'ς', 'σ'];

        // When - a folder is made at each form of é, at STRASSE and straße, and at both sigmas
        const told: string[] = [];
        for (const name of names) {
            told.push(await ending(async () => await door.mkdirat(held, name, 0o700)));
        }

        // Then - the ASCII name alone is answered
        expect(told).toStrictEqual([
            expect.stringMatching(unprovenWords),
            expect.stringMatching(unprovenWords),
            'answered',
            expect.stringMatching(unprovenWords),
            expect.stringMatching(unprovenWords),
            expect.stringMatching(unprovenWords),
        ]);
    });
});

// value: the verbs the emulated kernel refuses until EMULATE-PROCESS holds processes. That lot lifts a verb by taking
// it out of this list in the commit that proves it with its kernel cases.
const stillRefused = ['dial', 'getpgid', 'getsid', 'held', 'kill', 'listen', 'peercred', 'spawn'] as const;

describe('refused until EMULATE-PROCESS', () => {
    afterEach(settled);

    test.each(stillRefused)('%s is refused by the emulated kernel', async (verb) => {
        // Given - a machine of Linux, its door loaded
        const { door, held, kernel } = await grounded(systems[0]);
        const calls: Readonly<Record<(typeof stillRefused)[number], () => Promise<unknown> | unknown>> = {
            dial: async () => await kernel.dial(`${systems[0].root}/socket`),
            getpgid: async () => await door.getpgid(1),
            getsid: async () => await door.getsid(1),
            held: () => kernel.self.held(),
            kill: async () => await kernel.kill(1, 0),
            listen: async () => await kernel.listen(held, 'socket', 0o600),
            peercred: async () => await door.peercred({}),
            spawn: async () => await kernel.spawn({}),
        };

        // Then - the verb is refused with the sentence that names the lot that holds it
        expect(await ending(calls[verb])).toMatch(/^refused: nobody has proven what .* EMULATE-PROCESS$/u);
    });
});
