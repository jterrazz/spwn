import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Anchor, Head } from '../../../composition.ts';

const context = background();

// value: what one case of the anchor's suite saw: the head read, whether one is kept, and the failures met, each as
// whether it was thrown.
export type Seen = readonly unknown[];

// value: an anchor of the adapter under proof, never written, and the lock that locks it as a keychain is locked.
export type Opened = () => readonly [anchor: Anchor, lock: () => void];

async function failed(act: () => Promise<unknown>): Promise<boolean> {
    try {
        await act();
    } catch {
        return true;
    }
    return false;
}

const none: Head = { digest: '', generation: 0n };

// invariant: every adapter of the anchor passes this suite, the fake included and the login keychain's once a run of it
// is handed in: open answers an anchor never written, and lock locks it as a keychain is locked. Each case answers what
// it saw, which a proof holds to what the suite wants beside it.
export const anchorSuite = {
    'a head written is the head read back': {
        async run(open: Opened): Promise<Seen> {
            const [anchor] = open();
            const written: Head = {
                digest: '4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945',
                generation: 2n ** 53n,
            };
            await anchor.write(context, written);
            return [await anchor.read(context), written];
        },
        wants: (seen: Seen): Seen => [[seen[1], true], seen[1]],
    },
    'a locked anchor is an error, never no head': {
        async run(open: Opened): Promise<Seen> {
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
        wants: (): Seen => [true, true],
    },
    'an anchor never written keeps no head': {
        async run(open: Opened): Promise<Seen> {
            const [anchor] = open();
            return [await anchor.read(context)];
        },
        wants: (): Seen => [[none, false]],
    },
} as const;
