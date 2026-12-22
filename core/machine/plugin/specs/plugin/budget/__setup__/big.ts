import { withDocuments } from '../../../../../../extension/filed.ts';
import type { Prepared } from '../../../../../../extension/key.ts';
import type { Ran } from '../../../../../../extension/machine.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { asOne } from '../../../../../../kernel/confirmation/sharing.ts';
import { inWorld } from '../../__setup__/store.ts';

function plugin(app: string, more = ''): string {
    return `kind: plugin\nsummary: 'One.'\n${more}app:\n${app}`;
}

function numbered(count: number, of: (at: string) => readonly [string, string]) {
    return Array.from({ length: count }, (_, at) => of(String(at + 1)));
}

// value: the plugins of a full computer, by manager: enough of each that one question per plugin shows.
export const parts = {
    apt: numbered(24, (at) => [
        `@big/apt-${at}`,
        plugin(`    install:\n        apt: [deb-${at}, deb-${at}-data]\n`),
    ]),
    bun: numbered(5, (at) => [
        `@big/bun-${at}`,
        plugin(`    install:\n        bun: js-${at}\n`),
    ]),
    mise: numbered(14, (at) => [
        `@big/mise-${at}`,
        plugin(`    install:\n        mise: tool-${at}\n`),
    ]),
    script: numbered(10, (at) => [
        `@big/script-${at}`,
        plugin(
            `    install:\n        script:\n            - run: setup-${at}\n              installed-if: { path: ~/.setup-${at} }\n`,
        ),
    ]),
    seen: numbered(6, (at) => [
        `@big/seen-${at}`,
        plugin(
            `    installed-if: { command: seen-${at} }\n    install:\n        apt: [seen-${at}]\n`,
        ),
    ]),
};

const all = Object.values(parts).flat();

export type Big = ReturnType<typeof bigWorld>;

// value: an Ubuntu that holds Bun and mise and none of the plugins, with what its commands are doing: how many it runs
// at once at most, and its round trips, the commands asked at once being one. A guest that takes a second to answer takes
// a second for each, however busy the computer of the proof is. `alone`, it answers no question about several names or
// several paths at once.
export function bigWorld(alone = false) {
    const packs = new Map([
        [
            '@big/rest',
            `kind: pack\nsummary: 'The rest.'\nplugins: [${all
                .filter((_, at) => at % 2 === 1)
                .map(([name]) => `'${name}'`)
                .join(', ')}]\n`,
        ],
    ]);
    const dev = inWorld('linux', { beside: new Map(all), store: false }, packs);
    dev.held.add('bun').add('mise');
    const { run } = dev;
    const busy = { most: 0, now: 0, trips: 0 };
    let trip: Promise<void> | undefined;
    Object.defineProperty(dev, 'run', {
        value: async (...given: Parameters<typeof run>): Promise<Ran> => {
            busy.now += 1;
            busy.most = Math.max(busy.most, busy.now);
            trip ??= new Promise((back) => {
                setImmediate(() => {
                    trip = undefined;
                    busy.trips += 1;
                    back();
                });
            });
            await trip;
            try {
                const ran = await run(...given);
                return alone && grouped(given.slice(1).map(String)) ? { exit: 127, output: '' } : ran;
            } finally {
                busy.now -= 1;
            }
        },
    });
    return { busy, dev };
}

function grouped(words: readonly string[]): boolean {
    return (
        (words[0] === 'apt-cache' && words.length > 9) ||
        (words[0] === 'dpkg-query' && words.length > 4) ||
        (words[2] ?? '').startsWith('while ')
    );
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
