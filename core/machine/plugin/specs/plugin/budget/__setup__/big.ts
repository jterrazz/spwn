import { wordsOf } from '../../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { withDocuments } from '../../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../../extension/key.ts';
import type { Ran } from '../../../../../../extension/machine.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { asOne } from '../../../../../../kernel/confirmation/sharing.ts';
import { inWorld } from '../../__setup__/store.ts';

type Part = readonly (readonly [name: string, file: string])[];

function part(many: number, kind: string, app: (at: string) => string): Part {
    return Array.from({ length: many }, (_, at) => {
        const own = String(at + 1);
        return [`@big/${kind}-${own}`, `kind: plugin\nsummary: 'One.'\napp: ${app(own)}\n`];
    });
}

// value: the plugins of a full computer, by manager: enough of each that one question per plugin shows. The home
// manager of the system installs the first ones: apt on an Ubuntu, Homebrew's formulae and casks on a Mac.
export const parts = {
    apps: part(
        24,
        'app',
        (at) => `{ install: { apt: [deb-${at}, deb-${at}-data], brew: keg-${at} } }`,
    ),
    bun: part(5, 'bun', (at) => `{ install: { bun: js-${at} } }`),
    casks: part(8, 'cask', (at) => `{ install: { apt: [win-${at}], cask: win-${at} } }`),
    mise: part(14, 'mise', (at) => `{ install: { mise: tool-${at} } }`),
    script: part(
        10,
        'script',
        (at) =>
            `{ install: { script: [{ run: setup-${at}, installed-if: { path: '~/.set up-${at}' } }] } }`,
    ),
    seen: part(
        6,
        'seen',
        (at) =>
            `{ installed-if: { command: seen-${at} }, install: { apt: [seen-${at}], brew: seen-${at} } }`,
    ),
};

const all = Object.values(parts).flat();

// value: what a machine makes of a grouped question: the answer it gives in place of the one it would have, or a throw.
export type Bend = (ran: Ran, words: readonly string[]) => Ran;

// value: a machine that answers no question about several names or several paths at once, so each is asked alone.
export const alone: Bend = () => ({ exit: 127, output: '' });

// value: whether a command asks about several names or several paths at once.
function grouped(words: readonly string[]): boolean {
    return (
        (words[0] === 'apt-cache' && words.length > 8) ||
        (words[0] === 'brew' && words[1] === 'info' && words.length > 5) ||
        (words[2] ?? '').startsWith('while ')
    );
}

export type Big = ReturnType<typeof bigWorld>;

// value: a machine that holds Bun and mise and none of the plugins, with what its commands are doing: how many it runs
// at once at most, and its round trips, the commands asked at once being one. A guest that takes a second to answer
// takes a second for each, however busy the computer of the proof is.
export function bigWorld(system: 'linux' | 'macos' = 'linux', bend: Bend = (ran) => ran) {
    const rest = all.filter((_, at) => at % 2 === 1).map(([name]) => `'${name}'`);
    const pack = `kind: pack\nsummary: 'The rest.'\nplugins: [${rest.join(', ')}]\n`;
    const dev = inWorld(
        system,
        { beside: new Map(all), store: false },
        new Map([['@big/rest', pack]]),
    );
    dev.held.add('bun');
    dev.held.add('mise');
    const { run } = dev;
    const busy = { most: 0, now: 0, trips: 0 };
    let trip: Promise<void> | undefined;
    Object.defineProperty(dev, 'run', {
        value: async (...given: Parameters<typeof run>): Promise<Ran> => {
            busy.now += 1;
            busy.most = Math.max(busy.most, busy.now);
            trip ??= new Promise((resolve) => {
                setImmediate(() => {
                    trip = undefined;
                    busy.trips += 1;
                    resolve();
                });
            });
            await trip;
            try {
                const ran = await run(...given);
                const words = wordsOf(given);
                return grouped(words) ? bend(ran, words) : ran;
            } finally {
                busy.now -= 1;
            }
        },
    });
    return { busy, dev };
}

// value: the two keys of a file that names half the plugins and packs the other half, planned as the Machinefile plans
// them: each step's words and command, and each notice; or the refusal.
export async function plannedBy({ dev }: Pick<Big, 'dev'>): Promise<unknown> {
    const plugins = JSON.stringify(all.filter((_, at) => at % 2 === 0).map(([name]) => name));
    const documents = new Map([
        ['plugins', plugins],
        ['packs', '["@big/rest"]'],
    ]);
    try {
        return await asOne(background(), async (context) => {
            const plans: (Prepared | undefined)[] = [];
            for (const [name, document] of documents) {
                const key = (dev.part.keys ?? []).find((one) => one.name === name);
                plans.push(
                    await key?.prepare?.(withDocuments(context, documents), dev, document, []),
                );
            }
            return plans.map((plan) => [
                plan?.steps.map((step) => [step.does(), step.run(), step.root()]),
                plan?.notices,
            ]);
        });
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: how many of the commands a machine ran open with the words given.
export function count(ran: readonly string[], opening: string): number {
    return ran.filter((line) => line.startsWith(opening)).length;
}
