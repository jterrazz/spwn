import type { Files } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { errMeanwhile } from '@spwn/primitives/library';
import {
    chmodSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    symlinkSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { swapped } from '../swapped.ts';
import { acting } from './support/acting.ts';
import { cleared, local, short } from './support/ground.ts';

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
    const replace = async (through: (files: Files) => Files = (files) => files) => {
        await visited(root, async (files) => {
            const text = { data: bytes('is\n'), name: file, was: bytes('was\n') };
            await swapped(context, through(files), text);
        });
    };
    return { at: join(root, file), replace, root };
}

const names = (root: string): readonly string[] =>
    readdirSync(join(root, 'machinefiles')).toSorted();

const filling = acting((files) => ({
    twin: async (...given) => {
        await files.twin?.(...given);
        throw new Error('failed: dev.yaml: ENOSPC');
    },
}));

// value: the files of a computer whose kernel says some of them changed two hours ago.
const ageing = (isOld: (name: string) => boolean) =>
    acting((files) => ({
        fileAltered: async (given, name) => {
            const said = (await files.fileAltered?.(given, name)) ?? 0n;
            return isOld(name) ? said - 2n * 3_600_000_000_000n : said;
        },
    }));

// value: the files of a computer that says one thing more of the file, and never of its copy.
const marking = (mark: string, isCopy: (name: string) => boolean) =>
    acting((files) => ({
        marks: async (given, name) => {
            const said = (await files.marks?.(given, name)) ?? [];
            return isCopy(name) ? said : [mark, ...said];
        },
    }));

type Marks = {
    readonly carried: readonly (readonly string[])[];
    readonly given: readonly (readonly [string, readonly string[]])[];
    readonly kept: readonly (readonly [string, readonly string[]])[];
    readonly later: readonly (readonly [string, readonly string[]])[];
    readonly locked: readonly (readonly [string, readonly string[], readonly string[], string])[];
};

// value: what a Mac can put on a file, how each lock is set and lifted, and the programs that tell it all.
const onMac: Marks = {
    carried: [
        ['/usr/bin/stat', '-f', '%Sp %u %g %Sf'],
        ['/bin/ls', '-le'],
        ['/usr/bin/xattr', '-lx'],
    ],
    given: [
        [
            'an access list the folder hands down is on the file once, as it was',
            ['/bin/chmod', '+a', 'group:staff allow write,file_inherit'],
        ],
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
        [
            'the mark of a download',
            ['/usr/bin/xattr', '-w', 'com.apple.quarantine', '0083;5f5e1000;Safari;proof'],
        ],
    ],
    later: [
        ['that lets others write', ['/bin/chmod', '+a', 'group:staff allow write,file_inherit']],
        [
            'that forbids to delete',
            ['/bin/chmod', '+a', 'everyone deny delete,file_inherit,only_inherit'],
        ],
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
    given: [['the group a folder hands down is kept', ['/bin/chmod', 'g+s']]],
    kept: [['rights for everyone', ['/bin/chmod', '0747']]],
    later: [['of its group', ['/bin/chmod', 'g+s']]],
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

// value: a name of ours, for a file that holds the text.
function ours(text: string): string {
    const sum = new Bun.CryptoHasher('sha256').update(text).digest('hex');
    return `.spwn-${crypto.randomUUID().replaceAll('-', '')}-${sum}`;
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

    test('a leftover of ours the kernel says is over an hour old goes with the next change, and no other', async () => {
        // Given - old ones of ours, whole, empty and with a person's text, a young one, a link, a folder and near names
        const { replace, root } = await ground();
        const at = (name: string): string => join(root, 'machinefiles', name);
        const [old, young, empty] = [ours('left\n'), ours('left\n'), ours('cut\n')];
        const [link, folder] = [ours('left\n'), ours('left\n')];
        const theirs = [ours('is\n'), '.spwn-notes', `${old}.yaml`, `.${old}`];
        for (const name of [old, young, ...theirs]) {
            writeFileSync(at(name), 'left\n');
        }
        writeFileSync(at(empty), '');
        utimesSync(at(young), 0, 0);
        symlinkSync(at('.spwn-notes'), at(link));
        mkdirSync(at(folder));

        // When - the file beside is changed, every one but the young said to be two hours old
        await replace(ageing((name) => !name.endsWith(young)));

        // Then - the old files that hold our text or none are gone, and no other
        const left = [young, link, folder, ...theirs, 'dev.yaml'];
        expect(names(root)).toStrictEqual(left.toSorted());
    });

    test('a full disk is said in those words, and nothing stays', async () => {
        // Given - a computer whose disk fills while the new text is written
        const { at, replace, root } = await ground();

        // When - the text is replaced
        const asked = replace(filling);

        // Then - it says the disk is full, and the file is as it was, alone
        await expect(asked).rejects.toThrow('the disk is full');
        expect(readFileSync(at, 'utf8')).toBe('was\n');
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test.each([
        ['flags 32768', 'its flags, 32768'],
        ['list group:proof:staff:20:allow:write', 'its access list'],
        ['attribute proof.note 00', 'its attribute proof.note'],
    ])('a copy without `%s` is refused and goes', async (mark, says) => {
        // Given - a file that carries one thing its copy does not take
        const { at, replace, root } = await ground();

        // When - its text is replaced
        const asked = replace(marking(mark, (name) => name.includes('.spwn-')));

        // Then - what it would lose is named, and the file stays as it was
        await expect(asked).rejects.toThrow(`dev.yaml would lose ${says}`);
        expect(readFileSync(at, 'utf8')).toBe('was\n');
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test('a file whose versions the system keeps is changed as any other', async () => {
        // Given - the flag that system alone writes, which no copy takes
        const { at, replace } = await ground();

        // When - its text is replaced
        const isCopy = (name: string): boolean =>
            name.includes('.spwn-') && readFileSync(at, 'utf8') === 'was\n';
        const asked = replace(marking('flags 64', isCopy));

        // Then - it goes through
        await asked;
        expect(readFileSync(at, 'utf8')).toBe('is\n');
    });

    test('rights somebody changes just before the swap are kept, and the change is to be made again', async () => {
        // Given - a file its owner closes to others once it is copied
        const { at, replace, root } = await ground();
        const closing = acting((files) => ({
            exchange: async (...given) => {
                if (readFileSync(at, 'utf8') === 'was\n') {
                    chmodSync(at, 0o600);
                }
                await files.exchange(...given);
            },
        }));

        // When - its text is replaced
        const asked = replace(closing);

        // Then - the old text is back with the new rights, and nothing stands beside
        await expect(asked).rejects.toBe(errMeanwhile);
        expect(readFileSync(at, 'utf8')).toBe('was\n');
        expect(statSync(at).mode % 0o1000).toBe(0o600);
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test.each([
        ['added to', [], ['attribute proof.note 00']],
        ['taken from', ['attribute proof.note 00'], []],
    ])('an attribute %s the file just before the swap is kept', async (_what, had, has) => {
        // Given - a computer that says the old file and its copy alike, then the old one otherwise once it is beside
        const { at, replace, root } = await ground();
        const noting = acting((files) => ({
            marks: async (...given) => {
                const isOut = readFileSync(at, 'utf8') === 'is\n';
                return [...((await files.marks?.(...given)) ?? []), ...(isOut ? has : had)];
            },
        }));

        // When - its text is replaced
        const asked = replace(noting);

        // Then - the old file is back, and the change is to be made again
        await expect(asked).rejects.toBe(errMeanwhile);
        expect(readFileSync(at, 'utf8')).toBe('was\n');
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test('a file whose marks cannot be read after the swap gets its old text back', async () => {
        // Given - a computer that says no more what the file carried once the new text is in place
        const { at, replace, root } = await ground();
        const silent = acting((files) => ({
            marks: async (...given) => {
                if (readFileSync(at, 'utf8') !== 'was\n') {
                    throw new Error('failed: dev.yaml: EIO');
                }
                return (await files.marks?.(...given)) ?? [];
            },
        }));

        // When - its text is replaced
        const asked = replace(silent);

        // Then - nothing is changed, and nothing stands beside
        await expect(asked).rejects.toBe(errMeanwhile);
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

    test.each(marks.given)('%s', async (_what, command) => {
        // Given - a folder that gives something of its own to each file made in it, and a file made so
        const { at, replace, root } = await ground();
        ran(...command, join(root, 'machinefiles'));
        rmSync(at);
        writeFileSync(at, 'was\n');
        const before = carried(at);

        // When - its text is replaced
        await replace();

        // Then - the new file carries the same, no less and no more
        expect(readFileSync(at, 'utf8')).toBe('is\n');
        expect(carried(at)).toStrictEqual(before);
        expect(names(root)).toStrictEqual(['dev.yaml']);
    });

    test.each(marks.later)(
        'a folder that began to hand down a list %s changes no right of the file',
        async (_what, command) => {
            // Given - a file made before its folder gave something of its own to each new one
            const { at, replace, root } = await ground();
            ran(...command, join(root, 'machinefiles'));
            const before = carried(at);

            // When - its text is replaced
            await replace();

            // Then - the new file carries what the old one did, and nothing of ours stays
            expect(readFileSync(at, 'utf8')).toBe('is\n');
            expect(carried(at)).toStrictEqual(before);
            expect(names(root)).toStrictEqual(['dev.yaml']);
        },
    );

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
