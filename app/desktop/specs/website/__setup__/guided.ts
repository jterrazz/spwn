import type { Fleet } from '../../../src/application/fleet/gateway.ts';
import type { Engine } from '../../../src/application/gateway/engine.ts';
import type { Granting, Reached, Shell } from '../../../src/application/gateway/shell.ts';
import { guiding } from '../../../src/composition/guide.ts';
import type { Guiding } from '../../../src/infrastructure/inbound/window/pages/guide/guiding.ts';
import { framed } from '../../../src/infrastructure/outbound/around/framed.ts';
import type { Permitted } from '../../../src/infrastructure/outbound/around/framed.ts';
import { NAMING } from '../../../src/infrastructure/outbound/around/guide.ts';

// invariant: the Guide of the proof build: the real walk of the desktop's own steps, over a device, a macOS and an
// invariant: engine that stand in for the real ones, staged by the words of the address as the mock's is: `s` the step
// invariant: it opens on, `ln` what an ask of Local Network finds (`allowed`, `denied`), asked once before it is drawn,
// invariant: `login=0` a login item not registered and `notif` what macOS holds of Notifications. A proof stages it; no release holds it.

// value: the device of the mock: Apple silicon, 212 GB free, named Macbook.
const DEVICE = { chip: 'apple', free: 212_000_000_000, name: 'Macbook' } as const;

// value: what an ask finds, by the word of the address.
const FOUND: Readonly<Record<string, Reached>> = {
    allowed: 'allowed',
    denied: 'refused-or-unreachable',
};

// value: what macOS holds of Notifications, by the word of the address.
const HELD: Readonly<Record<string, Granting>> = { denied: 'denied', granted: 'granted' };

// value: the engine that stands in: it keeps the name it is given, and hands an empty tree.
function engineOf(): Engine {
    return {
        act: async (call) => {
            const name = call.arguments.name ?? '';
            return await Promise.resolve(
                call.call === NAMING
                    ? { says: `This Mac is named ${name} in Spwn.`, state: 'done' }
                    : { says: 'Done.', state: 'done' },
            );
        },
        follow: () => () => undefined,
        list: () => () => undefined,
        navigate: (heard) => {
            heard({ agent: [], machine: [], os: [] });
            return () => undefined;
        },
        plan: async () => await Promise.resolve({ state: 'refused', why: 'no plan is read' }),
        read: (_page, _asked, heard) => {
            heard({ state: 'absent' });
            return () => undefined;
        },
    };
}

// value: the macOS that stands in: it holds what the address says, answers an ask with what the address says it finds,
// value: grants Notifications when asked, and registers the login item as pressed.
function permittedBy(asked: URLSearchParams): Permitted {
    let login: Granting = asked.get('login') === '0' ? 'not-asked' : 'granted';
    let notifications: Granting = HELD[asked.get('notif') ?? ''] ?? 'not-asked';
    let reached: Reached = 'untried';
    return {
        allow: (answered) => {
            notifications = 'granted';
            answered();
        },
        login: async (on) => {
            login = on ? 'granted' : 'not-asked';
            return await Promise.resolve({ login, state: 'switched' });
        },
        open: () => undefined,
        reach: async () => {
            reached = FOUND[asked.get('ln') ?? ''] ?? 'unread';
            return await Promise.resolve(reached);
        },
        read: (heard) => {
            heard({
                'local-network': reached,
                login,
                notifications,
                'touch-id': 'unavailable',
            });
            return () => undefined;
        },
    };
}

/** The Guide staged by the words of an address, and the step it opens on. */
export async function guided(
    asked: URLSearchParams,
    fleet: Pick<Fleet, 'hypervisor'>,
): Promise<{ readonly guiding: Guiding; readonly start: number }> {
    let text: string | undefined;
    const shell: Pick<Shell, 'app' | 'keep' | 'kept' | 'mac'> = {
        app: 'Spwn',
        keep: (kept) => {
            text = kept;
        },
        kept: () => text,
        mac: DEVICE,
    };
    const engine = framed(engineOf(), shell, () => () => undefined, permittedBy(asked));
    const staged = guiding(engine, shell, fleet);
    if (asked.has('ln')) {
        await staged.reach();
    }
    return { guiding: staged, start: Math.max(0, Number(asked.get('s') ?? '1') - 1) };
}
