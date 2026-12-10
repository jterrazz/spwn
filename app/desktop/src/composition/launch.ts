import type { Chooses, Engine } from '../application/gateway/engine.ts';
import { product } from '../application/gateway/shell.ts';
import type { Granted, Reached, Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';
import { AROUND } from '../application/navigation/state.ts';
import { framed } from '../infrastructure/outbound/around/framed.ts';
import type { Permitted } from '../infrastructure/outbound/around/framed.ts';
import { imaged } from '../infrastructure/outbound/around/imaged.ts';
import { VARIANTS } from '../infrastructure/outbound/demo/variant.ts';
import type { Variant } from '../infrastructure/outbound/demo/variant.ts';
import { nextEngine } from '../infrastructure/outbound/engine/engine.ts';
import { hypervisorOf } from '../infrastructure/outbound/engine/hypervisor.ts';
import { imagesOf } from '../infrastructure/outbound/engine/images.ts';
import { tauriTransport, windowTimer } from '../infrastructure/outbound/engine/tauri.ts';
import { tellerOf } from '../infrastructure/outbound/engine/told.ts';
import type { Timer, Transport } from '../infrastructure/outbound/engine/watched.ts';
import { answering } from './answered.ts';
import { refusedIn } from './refused.ts';

/**
 * What a launch asks of the desktop: the `source` it draws; the `variant` the demo answers in; the `page` it
 * opens on, when one is asked; whether its bar is `collapsed`; and what Find opens on, when it is `sought`.
 */
export type Launch = {
    readonly collapsed: boolean;
    readonly page: string | undefined;
    readonly sought: string | undefined;
    readonly variant: Variant;
    readonly source: 'demo' | 'engine';
};

/** What a build is: one of development, or a release. Its process says which; nothing else decides it. */
export type Profile = 'dev' | 'release';

// value: the launch of a release: the engine of this tree, which the app starts as its child, where the shell kept the
// value: desktop, and nothing a word could change.
const RELEASED: Launch = {
    collapsed: false,
    page: undefined,
    sought: undefined,
    variant: 'drawn',
    source: 'engine',
};

// value: the sources a word of a build of development can ask for; any other word asks for the demo.
const SOURCES = ['engine'] as const;

function after(words: readonly string[], flag: string): string | undefined {
    const at = words.indexOf(flag);
    return at === -1 ? undefined : words[at + 1];
}

/**
 * A launch, from the profile of its build and the words it was started with. A release draws the engine of this tree,
 * which it starts, and reads no word, so no build that ships shows the demo's Macs as real ones. A build of development
 * draws the demo unless `--source engine` asks for the engine of this tree, and reads `--variant` and one of the demo's, `--page`
 * and the name of a page, `--collapsed`, `--find` and what Find opens on; a word that is none of them asks for
 * nothing.
 */
export function launched(profile: Profile, words: readonly string[]): Launch {
    if (profile === 'release') {
        return RELEASED;
    }
    const variant = after(words, '--variant');
    const source = after(words, '--source');
    return {
        collapsed: words.includes('--collapsed'),
        page: after(words, '--page'),
        sought: after(words, '--find'),
        variant: VARIANTS.find((known) => known === variant) ?? 'drawn',
        source: SOURCES.find((known) => known === source) ?? 'demo',
    };
}

/** A first launch, on a shell that kept nothing, opens the Guide unless it asks for a page (QA-REAL's finding 4). */
export function firstOpened(launch: Launch, kept: string | undefined): Launch {
    return kept === undefined && launch.page === undefined
        ? { ...launch, page: AROUND.guide }
        : launch;
}

/**
 * The demo, as an entry that holds it hands it to the desktop: an engine, in the variant a launch asks for, which
 * reaches `allow` when the owner presses Allow for the notifications, and whose Guide says the `mac` the shell read.
 */
export type Demo = (variant: Variant, shell: Pick<Shell, 'allow' | 'mac'>) => Engine;

/**
 * The engine a launch draws: the `demo` its entry handed in, if any and asked for; the engine of this tree, asked
 * through the process, framed by the Guide, Settings and Images, which the desktop draws itself from what the shell
 * and the engine read. The process is reached by the `transport` handed, the window's own over `work` when none is;
 * when the process says why it started no engine, `unplaced`, or the shell reads why the engine refused to open, each
 * line that says nobody answers carries it. The window's own timer waits between two reads of macOS, unless a proof
 * hands `after`.
 */
export function chosen(
    launch: Launch,
    demo: Demo | undefined,
    reached: {
        readonly after?: Timer['after'];
        readonly shell: Shell;
        readonly transport?: Transport;
        readonly unplaced?: string;
        readonly work: Work;
    },
): Chooses & Engine {
    const { shell } = reached;
    if (launch.source === 'demo' && demo !== undefined) {
        return demo(launch.variant, shell);
    }
    const transport = reached.transport ?? tauriTransport(reached.work);
    const around = framed(
        nextEngine(transport, windowTimer, shell.app ?? product),
        shell.mac,
        hypervisorOf(transport),
        permittedBy(shell, reached.work, reached.after ?? windowTimer.after, tellerOf(transport)),
    );
    const images = imaged(around, imagesOf(transport));
    const placed = unplacedIn(images, reached.unplaced);
    return refusedIn(placed, shell, reached.work, windowTimer.after);
}

// invariant: the permissions are read by the shell, begun in the work the desktop holds, and again each time the window
// invariant: comes back to the front, so an answer given to macOS's prompt or in System Settings is seen; Local Network
// invariant: is said as the last try found it, untried before any, and is never read otherwise. A page closed hears
// invariant: nothing more, and a shell that reads none leaves every permission not read. After the Allow of the
// invariant: notifications, every open page reads them again once macOS says the owner answered (`answered.ts`). Each
// invariant: read that answered is told the engine (`told.ts`, plan amendment 195 (b)), and the window reads and tells
// invariant: once at launch and at each focus whatever page is open, so the engine's status and the menu bar never wait
// invariant: for a page that draws the permissions (GUIDE-FIX-C finding 2).
function permittedBy(
    shell: Shell,
    work: Work,
    waited: Timer['after'],
    tell: (read: Granted) => void,
): Permitted | undefined {
    const { network, permissions } = shell;
    if (permissions === undefined || network === undefined) {
        return undefined;
    }
    let reached: Reached = 'untried';
    const reading = async (): Promise<Granted | undefined> => {
        const said = await permissions();
        if (said !== undefined) {
            tell(said);
        }
        return said;
    };
    const standing = (): void => {
        work.begin(async () => {
            await reading();
        });
    };
    standing();
    shell.focused?.(standing);
    const answer = answering(reading, work, waited);
    return {
        allow: (answered) => {
            shell.allow();
            answer(answered);
        },
        ...(shell.app === undefined ? {} : { app: shell.app }),
        ...(shell.login === undefined ? {} : { login: shell.login }),
        open: network.open,
        reach: async () => {
            reached = await network.reach();
            return reached;
        },
        read: (heard) => {
            let open = true;
            const once = (): void => {
                work.begin(async () => {
                    const said = await reading();
                    if (open) {
                        heard(
                            said === undefined ? undefined : { ...said, 'local-network': reached },
                        );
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

/** The engine followed with why the app started none, `unplaced`, beside each line that says nobody answers. */
export function unplacedIn<Followed extends Engine>(
    engine: Followed,
    unplaced: string | undefined,
): Followed {
    if (unplaced === undefined) {
        return engine;
    }
    return {
        ...engine,
        follow: (heard) =>
            engine.follow((line) => {
                heard(line.state === 'absent' ? { ...line, unplaced } : line);
            }),
    };
}

function read(text: string | undefined): Record<string, unknown> {
    try {
        const value: unknown = JSON.parse(text ?? '');
        return typeof value === 'object' && value !== null ? { ...value } : {};
    } catch {
        return {};
    }
}

/**
 * The shell as a launch starts it: what it kept, with the page and the bar the launch asks for in their place, and
 * Find open on what it seeks. A launch that asks for none of them starts where the shell kept the desktop.
 */
export function starting(shell: Shell, launch: Launch): Shell {
    const seeking = launch.sought === undefined ? shell : { ...shell, sought: launch.sought };
    if (launch.page === undefined && !launch.collapsed) {
        return seeking;
    }
    let first = true;
    return {
        ...seeking,
        kept: () => {
            if (!first) {
                return shell.kept();
            }
            first = false;
            return JSON.stringify({
                ...read(shell.kept()),
                collapsed: launch.collapsed,
                ...(launch.page === undefined ? {} : { page: launch.page }),
            });
        },
    };
}
