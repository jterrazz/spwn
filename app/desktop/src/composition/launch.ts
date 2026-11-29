import type { Engine } from '../application/gateway/engine.ts';
import type { Shell } from '../application/gateway/shell.ts';
import { demoWorld, VARIANTS } from '../infrastructure/outbound/demo-world/world.ts';
import type { Variant } from '../infrastructure/outbound/demo-world/world.ts';
import { replacedEngine } from '../infrastructure/outbound/replaced-engine/engine.ts';
import { contributions } from './contributions.generated.ts';

/**
 * What a launch asks of the desktop: the `world` it draws; the `variant` the demo world answers in; the `page` it
 * opens on, when one is asked; whether its bar is `collapsed`; and what Find opens on, when it is `sought`.
 */
export type Launch = {
    readonly collapsed: boolean;
    readonly page: string | undefined;
    readonly sought: string | undefined;
    readonly variant: Variant;
    readonly world: 'demo' | 'engine';
};

/** What a build is: one of development, or a release. Its process says which; nothing else decides it. */
export type Profile = 'dev' | 'release';

// value: the launch of a release: the engine, where the shell kept the desktop, and nothing a word could change.
const RELEASED: Launch = {
    collapsed: false,
    page: undefined,
    sought: undefined,
    variant: 'drawn',
    world: 'engine',
};

function after(words: readonly string[], flag: string): string | undefined {
    const at = words.indexOf(flag);
    return at === -1 ? undefined : words[at + 1];
}

/**
 * A launch, from the profile of its build and the words it was started with. A release draws the engine and reads
 * no word, so no build that ships shows the demo world's Macs as real ones. A build of development draws the demo
 * world unless `--world engine` asks for the engine, and reads `--variant` and one of the demo world's, `--page`
 * and the name of a page, `--collapsed`, `--find` and what Find opens on; a word that is none of them asks for
 * nothing.
 */
export function launched(profile: Profile, words: readonly string[]): Launch {
    if (profile === 'release') {
        return RELEASED;
    }
    const variant = after(words, '--variant');
    return {
        collapsed: words.includes('--collapsed'),
        page: after(words, '--page'),
        sought: after(words, '--find'),
        variant: VARIANTS.find((known) => known === variant) ?? 'drawn',
        world: after(words, '--world') === 'engine' ? 'engine' : 'demo',
    };
}

/** The engine a launch draws: the demo world, with the extensions of the program, or the engine the Mac runs. */
export function chosen(launch: Launch): Engine {
    return launch.world === 'engine' ? replacedEngine() : demoWorld(launch.variant, contributions);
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
