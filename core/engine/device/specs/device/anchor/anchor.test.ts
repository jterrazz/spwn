import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Anchor as AnchorDoor, Head } from '../../../composition.ts';
import { Anchor } from '../__setup__/anchor.adapter.ts';

const context = background();

// value: what one case saw: the head read, whether one is kept, and the failures met, each as whether it was thrown.
type Marked = readonly unknown[];

// value: an anchor of the adapter under proof, never written, and the lock that locks it as a keychain is locked.
type Opened = () => readonly [anchor: AnchorDoor, lock: () => void];

const none: Head = { digest: '', generation: 0n };

async function failed(act: () => Promise<unknown>): Promise<boolean> {
    try {
        await act();
    } catch {
        return true;
    }
    return false;
}

// invariant: every adapter of the anchor passes this suite, the login keychain's once a run of it is handed in: open
// answers an anchor never written, and lock locks it as a keychain is locked.
const anchorSuite = {
    'a head written is the head read back': {
        async run(open: Opened): Promise<Marked> {
            const [anchor] = open();
            const written: Head = {
                digest: '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945',
                generation: 2n ** 53n,
            };
            await anchor.write(context, written);
            return [await anchor.read(context), written];
        },
        wants: (seen: Marked): Marked => [[seen[1], true], seen[1]],
    },
    'a locked anchor is an error, never no head': {
        async run(open: Opened): Promise<Marked> {
            const [anchor, lock] = open();
            await anchor.write(context, { digest: '00', generation: 2n });
            lock();
            return [
                await failed(async () => await anchor.read(context)),
                await failed(async () => {
                    await anchor.write(context, { digest: '00', generation: 3n });
                }),
            ];
        },
        wants: (): Marked => [true, true],
    },
    'an anchor never written keeps no head': {
        async run(open: Opened): Promise<Marked> {
            const [anchor] = open();
            return [await anchor.read(context)];
        },
        wants: (): Marked => [[none, false]],
    },
} as const;

const open: Opened = () => {
    const anchor = new Anchor();
    return [
        anchor,
        () => {
            anchor.locked = true;
        },
    ];
};

describe('anchor', () => {
    test('testTheAnchorHeldInTheProcessPassesTheSuite', async () => {
        // Given - the anchor held in the process, and every case of the suite
        const cases = Object.entries(anchorSuite);

        // When - each case runs on an anchor of its own
        const seen = await Promise.all(
            cases.map(async ([name, one]) => [name, await one.run(open)] as const),
        );

        // Then - each saw what the suite wants
        expect(seen.map(([name, one]) => [name, one])).toStrictEqual(
            cases.map(([name, one], at) => [name, one.wants(seen[at]?.[1] ?? [])]),
        );
    });
});
