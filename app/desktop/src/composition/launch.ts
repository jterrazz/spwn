import type { Engine } from '../application/gateway/engine.ts';
import type { Shell } from '../application/gateway/shell.ts';
import { demoWorld, VARIANTS } from '../infrastructure/outbound/demo-world/world.ts';
import type { Variant } from '../infrastructure/outbound/demo-world/world.ts';
import { replacedEngine } from '../infrastructure/outbound/replaced-engine/engine.ts';

/**
 * What a launch asks of the desktop: the `world` it draws, the demo world unless the engine the Mac runs is asked
 * for; the `variant` the demo world answers in; the `page` it opens on, when one is asked; and whether its bar is
 * `collapsed`.
 */
export type Launch = {
    readonly collapsed: boolean;
    readonly page: string | undefined;
    readonly variant: Variant;
    readonly world: 'demo' | 'engine';
};

function after(words: readonly string[], flag: string): string | undefined {
    const at = words.indexOf(flag);
    return at === -1 ? undefined : words[at + 1];
}

/**
 * A launch, read from the words it was started with: `--world demo` or `--world engine`, `--variant` and one of
 * the demo world's, `--page` and the name of a page, `--collapsed`. A word that is none of them asks for nothing.
 */
export function launched(words: readonly string[]): Launch {
    const variant = after(words, '--variant');
    return {
        collapsed: words.includes('--collapsed'),
        page: after(words, '--page'),
        variant: VARIANTS.find((known) => known === variant) ?? 'drawn',
        world: after(words, '--world') === 'engine' ? 'engine' : 'demo',
    };
}

/** The engine a launch draws: the demo world in the variant asked, or the engine the Mac already runs. */
export function chosen(launch: Launch): Engine {
    return launch.world === 'engine' ? replacedEngine() : demoWorld(launch.variant);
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
 * The shell as a launch starts it: what it kept, with the page and the bar the launch asks for in their place. A
 * launch that asks for neither starts where the shell kept the desktop.
 */
export function starting(shell: Shell, launch: Launch): Shell {
    if (launch.page === undefined && !launch.collapsed) {
        return shell;
    }
    let first = true;
    return {
        ...shell,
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
