import { background } from '@spwn/core/kernel/confirmation/context';
import {
    chmodSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    statSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { swapped } from '../swapped.ts';
import { twinsBy } from '../twin.ts';
import type { Twins } from '../twin.ts';
import { cleared, local, real, short } from './support/ground.ts';

afterEach(cleared);

const context = background();
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const file = 'machinefiles/dev.yaml';

function ran(...argv: string[]): string {
    const { exitCode, stderr, stdout } = Bun.spawnSync(argv);
    if (exitCode !== 0) {
        throw new Error(stderr.toString());
    }
    return stdout.toString();
}

async function ground() {
    const above = short();
    const root = join(above, 'fleet');
    mkdirSync(join(root, 'machinefiles'), { recursive: true });
    writeFileSync(join(root, file), 'was\n');
    for (const at of ['', 'machinefiles']) {
        chmodSync(join(root, at), 0o755);
    }
    chmodSync(join(root, file), 0o644);
    mkdirSync(join(above, 'home'), { mode: 0o700 });
    const { visited } = await local(join(above, 'home'), join(above, 'home', 'state'));
    const replace = async (twins: Twins = twinsBy(real.programs)(root)) => {
        await visited(root, async (files) => {
            const text = { data: bytes('is\n'), name: file, was: bytes('was\n') };
            await swapped(context, files, text, twins);
        });
    };
    return { at: join(root, file), replace, root };
}

const names = (root: string): readonly string[] =>
    readdirSync(join(root, 'machinefiles')).toSorted();

type Marks = {
    readonly carried: readonly (readonly string[])[];
    readonly kept: readonly (readonly [string, readonly string[]])[];
    readonly locked: readonly (readonly [string, readonly string[], readonly string[], string])[];
};

// value: what a Mac can put on a file, how each lock is set and lifted, and the programs that tell it all.
const onMac: Marks = {
    carried: [
        ['/usr/bin/stat', '-f', '%Sp %u %g %Sf'],
        ['/bin/ls', '-le'],
        ['/usr/bin/xattr', '-lx'],
    ],
    kept: [
        ['another group', ['/usr/bin/chgrp', 'everyone']],
        ['an access list', ['/bin/chmod', '+a', 'group:staff allow write']],
        [
            'a tag of Finder',
            ['/usr/bin/xattr', '-w', 'com.apple.metadata:_kMDItemUserTags', '("Red")'],
        ],
        ['an attribute of a program', ['/usr/bin/xattr', '-w', 'proof.note', 'kept']],
        ['the hidden flag', ['/usr/bin/chflags', 'hidden']],
    ],
    locked: [
        [
            'locked in Finder',
            ['/usr/bin/chflags', 'uchg'],
            ['/usr/bin/chflags', 'nouchg'],
            'dev.yaml is locked (uchg)',
        ],
        [
            'an access list that forbids to delete it',
            ['/bin/chmod', '+a', 'everyone deny delete'],
            ['/bin/chmod', '-N'],
            'deny delete',
        ],
    ],
};

// value: the same of a Linux, whose files have rights alone here.
const onLinux: Marks = {
    carried: [['/usr/bin/stat', '-c', '%A %u %g']],
    kept: [['rights for everyone', ['/bin/chmod', '0747']]],
    locked: [['read only', ['/bin/chmod', '0444'], ['/bin/chmod', '0644'], 'is read only']],
};

const marks = process.platform === 'darwin' ? onMac : onLinux;

// value: all this computer says of a file beside its text, its size and its dates.
function carried(at: string): readonly string[] {
    return marks.carried.map((argv) => {
        const said = ran(...argv, at);
        return argv[0] === '/bin/ls' ? said.split('\n').slice(1).join('\n') : said;
    });
}

describe('twin', () => {
    test.each([0o600, 0o640, 0o755])(
        'the new file has the rights of the old one: %o',
        async (mode) => {
            // Given - a file of those rights
            const { at, replace, root } = await ground();
            chmodSync(at, mode);

            // When - its text is replaced
            await replace();

            // Then - it has them, and nothing stands beside
            expect(statSync(at).mode % 0o1000).toBe(mode);
            expect(names(root)).toStrictEqual(['dev.yaml']);
        },
    );

    test('a read only file is refused and left as it was', async () => {
        // Given - a file its owner made read only
        const { at, replace, root } = await ground();
        chmodSync(at, 0o444);

        // When - its text is replaced
        const asked = replace();

        // Then - it is refused in those words
        await expect(asked).rejects.toThrow('dev.yaml is read only');
        expect(readFileSync(at, 'utf8')).toBe('was\n');
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test('a leftover of ours over an hour old goes with the next change, and no other file', async () => {
        // Given - one of ours that is old, one that is young, and names that are not exactly ours
        const { replace, root } = await ground();
        const ours = '.spwn-0a1b2c3d-0a1b-4a1b-8a1b-0a1b2c3d4e5f';
        const young = '.spwn-1a1b2c3d-0a1b-4a1b-8a1b-0a1b2c3d4e5f';
        const theirs = ['.spwn-notes', `${ours}.yaml`, `x${ours}`];
        for (const name of [ours, young, ...theirs]) {
            writeFileSync(join(root, 'machinefiles', name), 'left\n');
            if (name !== young) {
                utimesSync(join(root, 'machinefiles', name), new Date(0), new Date(0));
            }
        }

        // When - the file beside is changed
        await replace();

        // Then - the old one of ours alone is gone
        expect(names(root)).toStrictEqual([young, ...theirs, 'dev.yaml'].toSorted());
    });

    test('a full disk is said in those words, and nothing stays', async () => {
        // Given - a computer whose disk fills while the new text is written
        const { at, replace, root } = await ground();
        const programs: Twins['programs'] = {
            ...real.programs,
            run: async (asked, command) =>
                command.program === '/bin/dd'
                    ? await Promise.resolve({
                          errors: 'dd: ./x: No space left on device',
                          exit: 1,
                          output: '',
                      })
                    : await real.programs.run(asked, command),
        };

        // When - the text is replaced
        const asked = replace({ ...twinsBy(real.programs)(root), programs });

        // Then - it says the disk is full, and the file is as it was, alone
        await expect(asked).rejects.toThrow('the disk is full');
        expect(readFileSync(at, 'utf8')).toBe('was\n');
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test.each(marks.kept)('%s is on the new file', async (_what, command) => {
        // Given - a file that carries it
        const { at, replace, root } = await ground();
        ran(...command, at);
        const before = carried(at);

        // When - its text is replaced
        await replace();

        // Then - the new file carries the same
        expect(readFileSync(at, 'utf8')).toBe('is\n');
        expect(carried(at)).toStrictEqual(before);
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test.each(marks.locked)('%s is refused in those words', async (_what, lock, lift, says) => {
        // Given - a file its owner locked so
        const { at, replace, root } = await ground();
        ran(...lock, at);

        // When - its text is replaced
        const ended = await Promise.allSettled([replace()]);
        ran(...lift, at);

        // Then - it is refused in those words, and is as it was
        const why = ended.map((one) => (one.status === 'rejected' ? String(one.reason) : ''));
        expect(why.join('')).toContain(says);
        expect(readFileSync(at, 'utf8')).toBe('was\n');
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });
});
