import type {
    Granted,
    Network,
    Permissions,
    Reached,
    Shell,
} from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import { framed } from '../infrastructure/outbound/around/framed.ts';
import type { Permitted } from '../infrastructure/outbound/around/framed.ts';
import { nextEngine } from '../infrastructure/outbound/engine/engine.ts';
import { hypervisorOf } from '../infrastructure/outbound/engine/hypervisor.ts';
import { tauriTransport, windowTimer } from '../infrastructure/outbound/engine/tauri.ts';
import { tellerOf } from '../infrastructure/outbound/engine/told.ts';
import type { Acts, Timer, Transport } from '../infrastructure/outbound/engine/watched.ts';
import type { Variant } from '../infrastructure/outbound/fixture/world.ts';
import { answering } from './answered.ts';
import type { Framed } from './confirmed.ts';

/**
 * What a launch asks of the desktop: the `source` its fleet is read from; the `variant` the fixture answers in; and
 * the `page` it opens on, as the address of a route (`machines`, `machine/mac-mini/overview`), when one is asked.
 */
export type Launch = {
    readonly page: string | undefined;
    readonly source: 'engine' | 'fixture';
    readonly variant: Variant;
};

/** What a build is: one of development, or a release. Its process says which; nothing else decides it. */
export type Profile = 'dev' | 'release';

// value: the launch of a release: the engine of this tree, which the app starts as its child, where the shell kept the
// value: window, and nothing a word could change.
const RELEASED: Launch = { page: undefined, source: 'engine', variant: 'drawn' };

// value: the variants a word of a build of development can ask the fixture for; any other word asks for `drawn`.
const VARIANTS: readonly Variant[] = ['calm', 'drawn', 'real', 'unserved'];

function after(words: readonly string[], flag: string): string | undefined {
    const at = words.indexOf(flag);
    return at === -1 ? undefined : words[at + 1];
}

/**
 * A launch, from the profile of its build and the words it was started with. A release reads its fleet from the engine
 * of this tree, which it starts, and reads no word, so no build that ships draws the fixture's machines as real ones. A
 * build of development draws the fixture unless `--source engine` asks for the engine of this tree, and reads
 * `--variant` and one of the fixture's, and `--page` and the address of a route; a word that is none of them asks for
 * nothing.
 */
export function launched(profile: Profile, words: readonly string[]): Launch {
    if (profile === 'release') {
        return RELEASED;
    }
    const variant = after(words, '--variant');
    return {
        page: after(words, '--page'),
        source: after(words, '--source') === 'engine' ? 'engine' : 'fixture',
        variant: VARIANTS.find((known) => known === variant) ?? 'drawn',
    };
}

// value: what the app keeps between two launches: the address of the route the window was last on, and whether the
// value: Guide was walked to its end.
type Kept = { readonly guide?: 'walked'; readonly route?: string };

/** What the shell `held`, as the window reads it; nothing of a text that is no such object. */
export function keptOf(held: string | undefined): Kept {
    try {
        const value: unknown = JSON.parse(held ?? '');
        if (typeof value !== 'object' || value === null) {
            return {};
        }
        const guide: unknown = Reflect.get(value, 'guide');
        const route: unknown = Reflect.get(value, 'route');
        return {
            ...(guide === 'walked' ? { guide } : {}),
            ...(typeof route === 'string' && route.startsWith('#/') ? { route } : {}),
        };
    } catch {
        return {};
    }
}

/** Where a launch opens the window: the page asked, else the route kept, else none (the Command post). */
export function openedAt(launch: Launch, held: string | undefined): string | undefined {
    return launch.page === undefined ? keptOf(held).route : `#/${launch.page}`;
}

/** What the shell keeps once the window moved to `route`: beside the Guide's mark, never in its place. */
export function keeping(held: string | undefined, route: string): string {
    return JSON.stringify({ ...keptOf(held), route });
}

/** The text the shell keeps once the Guide was walked to its end, over what it `held`. */
export function walking(held: string | undefined): string {
    return JSON.stringify({ ...keptOf(held), guide: 'walked' });
}

/** Whether a launch draws the Guide: every one until it was walked to its end, unless it asks for a page. */
export function guidedAt(launch: Launch, held: string | undefined): boolean {
    return launch.page === undefined && keptOf(held).guide !== 'walked';
}

/**
 * The steps the Guide reads: the engine of this tree, asked through the process, framed by the desktop's own pages,
 * which it draws from what the shell and the engine read. The process is reached by the `transport` handed, the
 * window's own over `work` when none is. The window's own timer waits between two reads of macOS, unless a proof
 * hands `after`. Each act it runs, answered, is told the window's `acts`, when it hands them.
 */
export function stepsOn(reached: {
    readonly acts?: Acts;
    readonly after?: Timer['after'];
    readonly shell: Shell;
    readonly transport?: Transport;
    readonly work: Work;
}): Framed {
    const { shell } = reached;
    const transport = reached.transport ?? tauriTransport(reached.work);
    return framed(
        nextEngine(transport, windowTimer, shell.app, reached.acts),
        shell,
        hypervisorOf(transport),
        permittedBy(shell, reached.work, reached.after ?? windowTimer.after, tellerOf(transport)),
    );
}

// value: an ask of Local Network macOS held, whatever the prompt it may have raised became.
const held = (found: Reached): boolean =>
    found === 'not-yet' || found === 'refused-or-unreachable' || found === 'allowed';

// invariant: a read says Local Network as the last ask found it, untried before any, and sends nothing; once an ask was
// invariant: held it asks again by the same call, which raises no second prompt, and says what changed.
async function networked(
    network: Network,
    said: Granted,
    heard: (read: Permissions) => void,
    open: () => boolean,
): Promise<void> {
    const before = network.last();
    if (open()) {
        heard({ ...said, 'local-network': before });
    }
    if (!open() || !held(before)) {
        return;
    }
    const found = await network.reach();
    if (open() && found !== before) {
        heard({ ...said, 'local-network': found });
    }
}

// invariant: the permissions are read by the shell, begun in the work the desktop holds, and again each time the window
// invariant: comes back to the front, so an answer given to macOS's prompt or in System Settings is seen; Local Network
// invariant: is said as the last ask found it, untried before any: nothing is sent before the owner's first press of
// invariant: its Ask, since the first datagram has macOS show its prompt, and once an ask was held each read asks again
// invariant: by the same call, which raises no second prompt, and says what changed. A page closed hears nothing more, and a shell that reads none leaves every permission not read. After the Allow of the
// invariant: notifications, every open step reads them again once macOS says the owner answered (`answered.ts`). Each
// invariant: read that answered is told the engine (`told.ts`, plan amendment 195 (b)), and the window reads and tells
// invariant: once at launch and at each focus whatever it draws, so the engine's status and the menu bar never wait
// invariant: for the Guide (GUIDE-FIX-C finding 2).
function permittedBy(
    shell: Shell,
    work: Work,
    waited: Timer['after'],
    tell: (read: Permissions) => void,
): Permitted | undefined {
    const { network, permissions } = shell;
    if (permissions === undefined || network === undefined) {
        return undefined;
    }
    const reading=reader(permissions,network,tell);
    stand(shell, work, network, reading);
    const answer = answering(reading, work, waited);
    // invariant: each step refreshed by this answer uses the same system sample. A subsequent focus reads anew.
    let redraw: Granted | undefined;
    return {
        allow: (answered) => {
            shell.allow();
            answer((sample) => {
                redraw = sample;
                try {
                    answered();
                } finally {
                    redraw = undefined;
                }
            });
        },
        ...(shell.login === undefined ? {} : { login: shell.login }),
        open: network.open,
        reach: network.reach,
        read: (heard) => {
            let open = true;
            let revision = 0;
            const once = (): void => {
                const current = ++revision;
                const sample = redraw;
                if (sample !== undefined) {
                    heard({ ...sample, 'local-network': network.last() });
                    return;
                }
                work.begin(async () => {
                    const said = await reading();
                    if (said !== undefined) {
                        await networked(network, said, heard, () => open && revision === current);
                    } else if (open && revision === current) {
                        heard(undefined);
                    }
                });
            };
            once();
            const stop = shell.focused?.(once);
            return () => {
                open = false;
                stop?.();
            };
        },
    };
}

function stand(
    shell: Shell,
    work: Work,
    network: Network,
    reading: () => Promise<Granted | undefined>,
): void {
    const standing = (): void => {
        work.begin(async () => {
            if (held(network.last())) {
                await network.reach();
            }
            await reading();
        });
    };
    standing();
    shell.focused?.(standing);
}

function reader(permissions:NonNullable<Shell['permissions']>,network:Network,tell:(read:Permissions)=>void){
    return async (): Promise<Granted | undefined> => {
        const said = await permissions();
        if (said !== undefined) {
            tell({ ...said, 'local-network': network.last() });
        }
        return said;
    };

}
