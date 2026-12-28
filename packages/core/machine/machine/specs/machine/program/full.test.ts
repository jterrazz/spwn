import { chmodSync, existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { Program as Words } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { cleaned, fresh, names, text } from '../../../__tests__/machine/copying.ts';
import { built, Guest, shippedOf } from '../../../__tests__/machine/guest.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { pin, version } from '../../../__tests__/machine/program/kept.ts';
import { sh } from '../../../__tests__/machine/shell.adapter.ts';
import type { Shell } from '../../../composition.ts';
import { over } from '../../../composition.ts';
import type { Guests } from '../../../internal/application/gateway/guest.ts';
import { macOS } from '../../../internal/domain/machine.ts';
import { programPath, staged, write } from '../../../internal/domain/program.ts';

const context = background();
const older = 'spwn-next 0.1.0\n';
const newer = `spwn-next ${version}\n`;

// value: what `cat` says of a disk with no room, on Linux then on macOS.
const linuxFull = 'cat: write error: No space left on device\n';
const macFull = 'cat: stdout: No space left on device\n';

const behind =
    'The disk of dev is full: Spwn could not update its program in it. Free some room, then restart dev.';
const without =
    'The disk of dev is full: Spwn could not put its program in it, and the one there does not answer. The machine is on and SSH reaches it. Free some room, then restart dev.';

type Started = { readonly note: string; readonly refused: string; readonly state: string };

// value: a stopped machine of that system, its guest answered by that shell, started and stopped by the calls a person
// asks: what the start noted or refused, the state it left, and what was told at this Mac.
function machine(system: string, shell: Shell, bytes = built(version)) {
    const told: string[] = [];
    const guests: Guests = {
        dial: async () => await Promise.resolve(shell),
        pinned: async () => await Promise.resolve(pin),
    };
    const fleet = over(new Host({ name: 'dev', state: 'stopped', system }), [], {
        guests,
        made: async () => await Promise.resolve(true),
        programs: new Map([[system, shippedOf(version, bytes)]]),
        warn: (title, body) => {
            told.push(`${title}: ${body}`);
        },
    });
    const words = new Words({ calls: fleet.calls, name: 'spwn' });
    return {
        start: async (): Promise<Started> => {
            const [, answered, refused] = await words.told(context, ['machines', 'start', 'dev']);
            const [, listed] = await words.told(context, ['machines', 'list']);
            const note = /"note":"(?<said>[^"]*)"/u.exec(answered)?.groups?.said ?? '';
            const state = /"state":"(?<said>[^"]*)"/u.exec(listed)?.groups?.said ?? '';
            return { note, refused, state };
        },
        stop: async () => {
            await words.told(context, ['machines', 'stop', 'dev', '--yes']);
        },
        told,
    };
}

// value: a program of a guest that a real shell runs, which answers that version.
function script(answers: string): Uint8Array {
    return new TextEncoder().encode(`#!/bin/sh\necho ${answers}\n`);
}

// value: the system of the computer that runs the proof, whose own programs a real shell finds: each sums a file by
// its own.
const ownSystem = process.platform === 'darwin' ? macOS : 'linux';

// value: the disk of a guest a real shell runs in, full from now until the function answered is called. Linux itself
// refuses the copy, laid on `/dev/full`; a system with no such file has a `cat` that ends as one does there.
function crowded(home: string): () => void {
    if (existsSync('/dev/full')) {
        symlinkSync('/dev/full', join(home, staged));
        return () => undefined;
    }
    const cat = join(home, '../guest-bin/cat');
    writeFileSync(cat, `#!/bin/sh\nhead -c 8\necho '${macFull.trim()}' >&2\nexit 1\n`, {
        mode: 0o755,
    });
    return () => {
        rmSync(cat);
    };
}

afterAll(cleaned);

describe('full', () => {
    // invariant: only the owner of a machine frees room on its disk, and only while it is on.
    test.each([
        { refuses: linuxFull, system: 'linux' },
        { refuses: macFull, system: macOS },
    ])(
        'a $system machine whose disk is full stays on with the program it had, and says so',
        async ({ refuses, system }) => {
            // Given - a machine on an older program, and a disk that refuses the write midway
            const guest = new Guest(pin).lay(programPath, built('0.1.0'));
            guest.refuses = refuses;
            const dev = machine(system, guest);

            // When - it is started, then stopped and started again once it has room
            const first = await dev.start();
            const [files, told, writes] = [
                guest.files(),
                [...dev.told],
                guest.asked.filter((words) => words.join(' ') === write().join(' ')).length,
            ];
            guest.refuses = '';
            await dev.stop();
            const second = await dev.start();

            // Then - one write was tried, nothing of it is left, and the next start brings the program and says nothing
            expect([first, files, told, writes]).toStrictEqual([
                { note: behind, refused: '', state: 'running' },
                { [programPath]: older },
                [behind],
                1,
            ]);
            expect([second, guest.files()[programPath], dev.told]).toStrictEqual([
                { note: '', refused: '', state: 'running' },
                newer,
                [behind],
            ]);
        },
    );

    test.each([
        { laid: undefined, name: 'none' },
        { laid: new TextEncoder().encode('garbage'), name: 'one that does not run' },
    ])(
        'a full machine whose program there is $name stays on too, and says so',
        async ({ laid }) => {
            // Given - a full machine with no program that answers
            const guest = new Guest(pin);
            if (laid !== undefined) {
                guest.lay(programPath, laid);
            }
            guest.refuses = linuxFull;
            const dev = machine('linux', guest);

            // When - it is started
            const before = guest.files();
            const started = await dev.start();

            // Then - it is on, what it held is as it was, and its owner is told how it is reached
            expect([started, guest.files()]).toStrictEqual([
                { note: without, refused: '', state: 'running' },
                before,
            ]);
        },
    );

    test('a disk that is read only still fails the start, which stops the machine', async () => {
        // Given - a machine on an older program, whose disk takes no write at all
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        guest.refuses = `sh: 1: cannot create ${staged}: Read-only file system\n`;
        const dev = machine('linux', guest);

        // When - it is started
        const started = await dev.start();

        // Then - freeing room would not help, so it is unreached, stopped, and its program is as it was
        expect([
            started.refused.startsWith('machine.unreached'),
            started.refused.includes('Read-only file system'),
            started.state,
            guest.files(),
            dev.told,
        ]).toStrictEqual([true, true, 'stopped', { [programPath]: older }, []]);
    });

    test('the words a real shell runs know a disk that is full, and take away what they wrote', async () => {
        // Given - a home whose program runs, and a disk with no room for a copy beside it
        const [, home] = await fresh();
        const bin = join(home, '.local/bin');
        mkdirSync(bin, { recursive: true });
        await Bun.write(join(home, programPath), script('0.1.0'));
        chmodSync(join(home, programPath), 0o755);
        const dev = machine(ownSystem, sh(home, home), script(version));
        const freed = crowded(home);

        // When - it is started, then again once it has room
        const first = await dev.start();
        const [held, kept] = [names(bin), text(join(home, programPath))];
        freed();
        await dev.stop();
        const second = await dev.start();

        // Then - the first start kept the program and left no copy, and the second brought this build's
        expect([first, held, kept.includes('0.1.0')]).toStrictEqual([
            { note: behind, refused: '', state: 'running' },
            [programPath.slice('.local/bin/'.length)],
            true,
        ]);
        expect([second.note, second.state, text(join(home, programPath))]).toStrictEqual([
            '',
            'running',
            new TextDecoder().decode(script(version)),
        ]);
    });
});
