import { settled } from '@spwn/test/double';

import { interrupted } from '../../../../../engine/system/contract/errors.ts';
import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { configured } from '../../../__tests__/hypervisor/places.ts';
import { argsOf, none, told } from '../../../__tests__/hypervisor/told.ts';
import { leftIn } from '../../../contract/left.ts';

const name = 'build-dev';
const mark = `vms/vms/${name}/.spwn-guest`;

// value: the run a cancel falls in: the clone before its guest is in place or once it is, or the one that gives the
// marked guest its address.
type Instant = 'before' | 'marked' | 'placed';

// value: what goes wrong after the cancel: the list that looks for the guest, or its delete.
type Wrong = 'delete' | 'list';

// value: when the disk of the guest found was made: at the instant of the one cloned, as a clone's is, at another, as a
// person's own is, or unread.
type Born = 'clone' | 'other' | 'unread';

// value: a `tart` that puts a clone's guest in place before its run ends, as the real one does, whether it then ends by
// itself or by the signal of a cancel; the guest as it stands, and the clone of an image asked of it.
async function cut(
    instant: Instant,
    { born = 'clone', ends = 0, wrong }: { born?: Born; ends?: number; wrong?: Wrong } = {},
) {
    const folder = await disk('spwn-next');
    const instants = new Map([['vms/vms/base/disk.img', 20n]]);
    if (born !== 'unread') {
        instants.set(`vms/vms/${name}/disk.img`, born === 'clone' ? 20n : 21n);
    }
    Object.assign(folder.files, {
        fileBorn: async (_context: unknown, at: string) => await Promise.resolve(instants.get(at)),
    });
    const [context, cancel] = withCancel(background());
    let stands = false;
    const refused = { errors: 'Error: no\n', exit: 1, output: '' };
    const verbs: Record<string, () => Ran | undefined> = {
        clone: () => {
            if (instant !== 'before') {
                folder.lay(configured(name), '{"os":"linux"}', 0o600);
                folder.lay(`vms/vms/${name}/disk.img`, 'disk', 0o600);
                stands = true;
            }
            if (instant !== 'marked') {
                cancel();
            }
            return { errors: '', exit: ends, output: '' };
        },
        delete: () => {
            stands = wrong === 'delete';
            return stands ? refused : undefined;
        },
        list: () => {
            const row = { Disk: 50, Name: name, Running: false, Source: 'local' };
            return wrong === 'list' && context.signal.aborted
                ? refused
                : { errors: '', exit: 0, output: JSON.stringify(stands ? [row] : []) };
        },
        set: () => {
            cancel();
            return;
        },
    };
    const answers = (command: Command): Ran => verbs[command.args?.[0] ?? '']?.() ?? none(command);
    const [tart, runner] = told(answers, folder.root);
    tart.reads(folder.files);
    const failed: unknown = await tart
        .create(context, name, 'base', 'image')
        .catch((error: unknown) => error);
    const ran = argsOf(runner).map(([verb = '']) => verb);
    return { failed, marked: folder.there(mark), ran, stands };
}

describe('cut', () => {
    afterEach(settled);

    test.each([
        { ends: 0, instant: 'before' },
        { ends: 0, instant: 'placed' },
        { ends: 143, instant: 'placed' },
        { ends: 0, instant: 'marked' },
    ] as const)('a cancel in the clone of an image leaves no guest: %o', async (one) => {
        // Given - a `tart` that is cancelled at that instant of the clone of an image
        const { ends, instant } = one;

        // When - the clone is asked for
        const { failed, ran, stands } = await cut(instant, { ends });

        // Then - it is told as interrupted, and the guest that was made, if one was, is deleted
        expect([
            held(failed)?.mode.code,
            leftIn(failed),
            stands,
            ran.filter((verb) => verb === 'delete').length,
        ]).toStrictEqual([interrupted.code, undefined, false, instant === 'before' ? 0 : 1]);
    });

    test.each([
        { identity: false, instant: 'placed', wrong: 'list' },
        { identity: true, instant: 'placed', wrong: 'delete' },
        { identity: true, instant: 'marked', wrong: 'delete' },
    ] as const)('a guest that could not be taken back is said to be left: %o', async (one) => {
        // Given - a `tart` that is cancelled in the clone, then refuses what takes its guest back
        const { identity, instant, wrong } = one;

        // When - the clone is asked for
        const { failed, marked, stands } = await cut(instant, { wrong });

        // Then - the guest is said to be left, with the identity it was given where it was given one
        const left = leftIn(failed);
        expect([
            stands,
            held(failed)?.mode.code,
            left?.identity !== '',
            marked,
            left?.message.includes(name),
        ]).toStrictEqual([true, interrupted.code, identity, identity, true]);
    });

    test.each([
        { born: 'other', left: false },
        { born: 'unread', left: true },
    ] as const)('a guest that is not proved to be the clone stays: %o', async ({ born, left }) => {
        // Given - a clone that is cancelled, in whose time a person gave the name to a guest of his own
        const found = await cut('placed', { born });

        // When - its end is read
        const { failed, marked, ran, stands } = found;

        // Then - his guest is neither marked nor deleted, and is said to be left when nothing tells whose it is
        expect([
            stands,
            marked,
            ran.includes('delete'),
            leftIn(failed) !== undefined,
            leftIn(failed)?.identity ?? '',
        ]).toStrictEqual([true, false, false, left, '']);
    });

    test('a clone tart refused by itself touches no guest', async () => {
        // Given - a `tart` that refuses the clone, in whose time a stranger's guest took the name
        const folder = await disk('spwn-next');
        let stands = false;
        const [tart, runner] = told((command) => {
            if (command.args?.[0] !== 'clone') {
                return stands
                    ? { errors: '', exit: 0, output: `[{"Name":"${name}","Source":"local"}]` }
                    : none(command);
            }
            stands = true;
            return { errors: 'Error: the disk is full\n', exit: 1, output: '' };
        }, folder.root);

        // When - an image is cloned
        const failed: unknown = await tart
            .reads(folder.files)
            .create(background(), name, 'base', 'image')
            .catch((error: unknown) => error);

        // Then - nothing is asked of tart after its refusal, and no guest is said to be left
        expect([argsOf(runner).map(([verb]) => verb), leftIn(failed)]).toStrictEqual([
            ['list', 'clone'],
            undefined,
        ]);
    });
});
