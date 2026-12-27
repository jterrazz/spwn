import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Admin } from '../../../../../engine/system/contract/root.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { code, keep, owned, printed } from '../../../__tests__/machine/owned.ts';
import { unlocked, unreached } from '../../../contract/modes.ts';
import { writable } from '../../../internal/infrastructure/own/full.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { sealed, shut, tried } from '../../../internal/infrastructure/own/linux.ts';
import { flushed } from '../../../internal/infrastructure/own/steps.ts';

const context = background();

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

function lineOf({ command: { args = [], program } }: Admin): string {
    return [program, ...args].join(' ');
}

const flush = lineOf(flushed('linux'));
const print = '/bin/cat /etc/ssh/ssh_host_ed25519_key.pub';
const tries = `as-root ${lineOf(tried)}`;
const shuts = `as-root ${lineOf(shut)}`;
const asks = `as-root ${lineOf(writable)}`;

// value: a machine running Linux made from an image, started over a guest that holds the public password or not: every
// line it was asked, the logins by the key among them, and what it answers a line instead of its own answer.
function linux(
    given: {
        readonly answer?: (line: string) => number | undefined;
        readonly knows?: boolean;
        readonly public: boolean;
        readonly refuses?: Error;
        readonly says?: string;
    },
    pinned?: string,
): { readonly host: Host; readonly ran: string[]; readonly technology: Technology } {
    const technology = new Technology({ name: 'dev' }).leases('dev', 'behind', '192.168.64.7');
    const ran: string[] = [];
    let open = given.public;
    technology.inside = async (_name, command) => {
        const line = command.join(' ');
        ran.push(line);
        const exit = given.answer?.(line);
        if (exit !== undefined) {
            return await Promise.resolve({ errors: given.says ?? '', exit, output: '' });
        }
        if (line === shuts) {
            open = false;
        }
        const output = line === print ? `${pinned ?? printed}\n` : '';
        return await Promise.resolve({ exit: line === tries && open ? 3 : 0, output });
    };
    const shelf = inProcess();
    keep(shelf, 'dev', 'linux');
    const host = owned(technology, shelf);
    host.keys = {
        install: async () => await Promise.resolve([]),
        prove: async (_asked, address, hostKey) => {
            ran.push(`login ${address} pinned ${hostKey !== ''}`);
            await Promise.resolve();
            if (given.refuses !== undefined) {
                throw given.refuses;
            }
        },
    };
    host.knows = async () => await Promise.resolve(given.knows ?? true);
    return { host, ran, technology };
}

// value: what one start ran, and what its owner is told after it.
async function start(
    { host, ran }: ReturnType<typeof linux>,
    asked = context,
    again = false,
): Promise<{ readonly refused: string; readonly ran: readonly string[]; readonly told: string }> {
    if (again) {
        await host.stop(context, 'dev');
    }
    const before = ran.length;
    const refused = await code(host.start(asked, 'dev'));
    return { ran: ran.slice(before), refused, told: host.told('dev') ?? '' };
}

// value: a script of a closing run by the shell of this machine, its programs those of a guest whose account opens with
// `admin` or not, each said in a log; what the script answered, and the programs in their order.
function shelled(
    step: Admin,
    { checks, cut = 'none' }: { readonly checks: readonly number[]; readonly cut?: string },
): readonly [exit: null | number, log: string] {
    const folder = mkdtempSync(join(tmpdir(), 'spwn-closed-'));
    folders.push(folder);
    const log = join(folder, 'log');
    writeFileSync(log, '');
    const says = checks.map((exit, at) => `${String(at)}) exit ${String(exit)} ;;`).join(' ');
    const programs = {
        sync: `[ "$*" = '${cut}' ] && exit 1; exit 0`,
        unix_chkpwd: `said=$(od -An -c | tr -d ' \\n'); [ "$said" = 'admin\\0' ] || exit 9; n=$(grep -c unix_chkpwd '${log}'); case $((n - 1)) in ${says} esac`,
        usermod: 'exit 0',
    };
    let script = step.command.args?.[1] ?? '';
    for (const [name, text] of Object.entries(programs)) {
        const at = join(folder, name);
        writeFileSync(at, `#!/bin/sh\nprintf '%s\\n' "${name} $*" >> '${log}'\n${text}\n`);
        chmodSync(at, 0o755);
        script = script.replaceAll(new RegExp(`/(?:usr/s)?bin/${name}\\b`, 'gu'), at);
    }
    const { status } = spawnSync('/bin/sh', ['-c', script], { encoding: 'utf8' });
    return [status, readFileSync(log, 'utf8')];
}

const check = 'unix_chkpwd admin nullok\n';
const closes = 'sync \nusermod -p * admin\nsync /etc/shadow /etc\nsync \n';

describe('closed', () => {
    test('a machine its image left open is closed at its next start, once its key answered, and every later start only tries it, in silence', async () => {
        // Given - a machine an image of Spwn made, whose public password opens it
        const on = linux({ public: true });

        // When - it is started, stopped and started again
        const first = await start(on);
        await on.host.stop(context, 'dev');
        const second = await start(on);

        // Then - its host key is on its disk before it is pinned, the key's login answers before the closing, said once
        expect([first.refused, first.ran]).toStrictEqual([
            '',
            [print, flush, tries, 'login 192.168.64.7 pinned true', shuts],
        ]);
        expect(first.told).toContain('no longer opens this machine');
        expect(second).toStrictEqual({ ran: [print, tries], refused: '', told: '' });
    });

    test('a password its owner chose is never touched, nor the one of an image Spwn does not know, which each start says', async () => {
        // Given - a machine whose password is its owner's, and one made from an image by hand that `admin` opens
        const own = linux({ public: false });
        const byHand = linux({ knows: false, public: true });

        // When - each is started, the second one twice
        const chosen = await start(own);
        const said = await start(byHand);
        await byHand.host.stop(context, 'dev');
        const again = await start(byHand);

        // Then - neither is closed, the first in silence, the second with how to set a password at each start
        expect([chosen.ran.at(-1), chosen.told]).toStrictEqual([tries, '']);
        expect([said.ran, again.ran].flat()).not.toContain(shuts);
        const both = [said, again].map(({ refused, told }) => [
            refused,
            told.includes('still opens this machine'),
            told.includes('sudo passwd admin'),
        ]);
        expect(both).toStrictEqual([
            ['', true, true],
            ['', true, true],
        ]);
    });

    test('a machine whose key does not sign in keeps its password and runs, and says so', async () => {
        // Given - a machine its image left open, whose login by the key is refused
        const on = linux({ public: true, refuses: new Error('Permission denied (publickey)') });

        // When - it is started
        const { ran, refused, told } = await start(on);

        // Then - nobody is locked out: it runs, still open, and its owner reads why
        expect([refused, on.technology.where('dev'), ran.includes(shuts)]).toStrictEqual([
            '',
            'behind',
            false,
        ]);
        expect(told).toContain('Permission denied (publickey)');
    });

    test.each([
        ['its disk is full', 4, 'Free some room in it'],
        ['its disk is read-only', 5, 'Make it writable again'],
        ['its own program refuses it', 0, 'cannot lock /etc/passwd; try again later. To try'],
    ])(
        'a machine whose closing fails as %s runs on, still open, says why at each start, and is closed once it can be',
        async (_why, disk, words) => {
            // Given - a machine its image left open, whose disk takes no closing until it is mended
            let mended = false;
            const on = linux({
                answer: (line) => {
                    const says = new Map([
                        [shuts, 1],
                        [asks, disk],
                    ]).get(line);
                    return mended ? undefined : says;
                },
                public: true,
                says: 'usermod: cannot lock\n/etc/passwd; try again later.',
            });

            // When - it is started twice, then once more when it can be written
            const failed = [await start(on), await start(on, context, true)];
            const where = on.technology.where('dev');
            mended = true;
            const closed = await start(on, context, true);

            // Then - never refused nor stopped, its owner told what to do each time, then closed
            expect(failed.map(({ refused }) => refused)).toStrictEqual(['', '']);
            expect([where, on.technology.where('dev')]).toStrictEqual(['behind', 'behind']);
            expect(
                failed.map(({ told }) => [
                    told.includes('still opens this machine'),
                    told.includes(words),
                ]),
            ).toStrictEqual([
                [true, true],
                [true, true],
            ]);
            expect([closed.refused, closed.told.includes('no longer opens')]).toStrictEqual([
                '',
                true,
            ]);
        },
    );

    test('a guest whose agent is lost in the closing is stopped, as nothing reads what it left', async () => {
        // Given - a machine whose guest answers nothing more once its closing begins
        const on = linux({
            answer: (line) => {
                if (line === shuts) {
                    throw new Error('the guest agent is gone');
                }
                return;
            },
            public: true,
        });

        // When - it is started
        const { refused } = await start(on);

        // Then - refused and off
        expect([refused, on.technology.where('dev')]).toStrictEqual([unlocked.code, '']);
    });

    test.each([
        ['read-only, and the key signs in', 5, undefined, ''],
        ['read-only, and no key signs in', 5, new Error('Permission denied'), unreached.code],
        ['written as usual', 0, undefined, unreached.code],
    ])('a step of the key that fails on a disk %s', async (_when, disk, refuses, expected) => {
        // Given - a guest whose folder of keys cannot be given to its user
        const gives: Admin = { command: { args: ['x'], program: '/bin/chown' }, does: 'give it' };
        const on = linux({
            answer: (line) =>
                new Map([
                    [`as-root ${lineOf(gives)}`, 1],
                    [asks, disk],
                ]).get(line),
            public: false,
            ...(refuses && { refuses }),
        });
        const { keys } = on.host;
        on.host.keys = keys && { ...keys, install: async () => await Promise.resolve([gives]) };

        // When - it is started
        const { refused } = await start(on);

        // Then - it runs only when the key already there opens it and its disk is why
        expect([refused, on.technology.where('dev')]).toStrictEqual([
            expected,
            expected === '' ? 'behind' : '',
        ]);
    });

    test('a disk is called full or read-only only by the words of the guest\u2019s own programs', () => {
        // Given - what the program that writes says
        const says = [
            "head: error writing 'standard output': No space left on device",
            'sh: 1: cannot create /etc/.spwn.room: Read-only file system',
            'head: stdout: Permission denied',
            '',
        ];

        // When - each is asked by a real shell
        const read = says.map((said) => {
            const text = (writable.command.args?.[1] ?? '')
                .replaceAll('/usr/bin/head', `printf '%s' "${said}" >&2; true`)
                .replaceAll('/etc/.spwn.room', '/dev/null')
                .replaceAll('/bin/rm -f /dev/null', 'true');
            return spawnSync('/bin/sh', ['-c', text]).status;
        });

        // Then - each its own exit
        expect(read).toStrictEqual([4, 5, 0, 0]);
    });

    test('a machine that cannot tell is left as it is, and its owner reads that nothing says it', async () => {
        // Given - a machine whose own program does not answer
        const on = linux({ answer: (line) => (line === tries ? 2 : undefined), public: true });

        // When - it is started
        const { ran, refused, told } = await start(on);

        // Then - it runs, nothing changed in it
        expect([refused, ran.includes(shuts)]).toStrictEqual(['', false]);
        expect(told).toContain('Nothing says whether the public password');
    });

    test('a host key is pinned only once it is on the disk of its guest', async () => {
        // Given - a guest whose disk is never flushed
        const on = linux({ answer: (line) => (line === flush ? 1 : undefined), public: false });

        // When - it is started
        await start(on);
        const [kept] = await on.host.book.get(context, 'dev');

        // Then - no key is pinned, and it does not run
        expect([kept?.host_key ?? '', on.technology.where('dev')]).toStrictEqual(['', '']);
    });

    test('a guest made from an image answers the read back only when it refuses the public password', async () => {
        // Given - a guest an image is read back in: closed, open, then unable to say
        const answers = [0, 0, 3, 2, 1];
        const on = linux({
            answer: (line) => (line === tries ? answers.shift() : undefined),
            public: true,
        });
        await on.host.start(context, 'dev');

        // When - it is read back each time
        const read = [
            await code(on.host.readBack(context, 'dev')),
            await code(on.host.readBack(context, 'dev')),
            await code(on.host.readBack(context, 'dev')),
            await code(on.host.readBack(context, 'dev')),
        ];

        // Then - no answer but the refusal passes
        expect(read.map((one) => one === '')).toStrictEqual([true, false, false, false]);
    });

    test('the scripts, run by a real shell, say closed only on the word of the program that signs people in', () => {
        // Given - a guest that refuses `admin`, opens to it, or answers anything else
        const answers = [7, 0, 9, 4, 127];

        // When - the public password is tried
        const read = answers.map((exit) => shelled(tried, { checks: [exit] }));

        // Then - refused is 0, open is 3, and all the rest is unknown
        expect(read).toStrictEqual([0, 3, 2, 2, 2].map((exit) => [exit, check]));
    });

    test('the closing, run by a real shell, has the disk hold the file and its folder before it says anything, and tries it last', () => {
        // Given - a guest an image is made from, and a machine closed already, open, or unable to say
        const at = [
            shelled(sealed, { checks: [7] }),
            shelled(sealed, { checks: [0] }),
            shelled(sealed, { checks: [7], cut: '/etc/shadow /etc' }),
            shelled(shut, { checks: [7] }),
            shelled(shut, { checks: [0, 7] }),
            shelled(shut, { checks: [9] }),
        ];

        // Then - the build closes whatever it was, a flush that fails refuses, a machine changes only when it opens
        expect(at).toStrictEqual([
            [0, `${closes}${check}`],
            [3, `${closes}${check}`],
            [1, 'sync \nusermod -p * admin\nsync /etc/shadow /etc\n'],
            [0, check],
            [0, `${check}${closes}${check}`],
            [2, check],
        ]);
    });
});
