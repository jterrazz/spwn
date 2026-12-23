import type { Act, Ask } from './acts.ts';
import { needOf } from './commands.ts';
import type { Answer, Fleet, Ran } from './gateway.ts';
import type { Call } from './model.ts';
import { reviewed } from './reviewed.ts';
import type { View } from './viewed.ts';

// value: the acts that destroy or remove what only their plan names: the engine gives no mark to send back with them.
const REMOVING: ReadonlySet<string> = new Set([
    'accounts.sign-out',
    'automations.remove',
    'ports.unshare',
    'storage.free',
    'storage.move',
]);

const NOTHING = 'Nothing was sent.';
const refused = (why: string): Ran => ({
    kind: 'refused',
    said: `${why.charAt(0).toUpperCase()}${why.slice(1).replace(/\.?$/u, '.')} ${NOTHING}`,
});

// value: what a plan does, without the size of a folder, which its programs change at every moment.
const SIZE =
    /: (?:\d[\d.]* [KMGT]?B|its size (?:took too long to measure|could not be measured))/gu;
const same = (one: readonly string[], other: readonly string[]): boolean =>
    JSON.stringify(one.map((step) => step.replaceAll(SIZE, ''))) ===
    JSON.stringify(other.map((step) => step.replaceAll(SIZE, '')));

type Source = Pick<Fleet, 'built' | 'plan' | 'run'>;
type Asking = { readonly ask: Ask; readonly source: Source; readonly view: () => View };

// invariant: an act that removes leaves only while its plan, read again after the yes, still says what its question
// invariant: showed. A plan that fails or comes late sends nothing and says so; one that says something else is asked
// invariant: again, its name typed again; an act no question showed the plan of is never sent.
export function replanning({ ask, source, view }: Asking) {
    const shown = new WeakMap<Call, readonly string[]>();
    const asked = async (act: Act): Promise<Answer | undefined> => {
        if (act.plan !== undefined) {
            shown.set(act.call, act.plan);
        }
        return await ask(act);
    };
    const run: Fleet['run'] = async (call, answer, ...given) => {
        const plan = shown.get(call);
        if (plan === undefined) {
            return refused('What this would do was not read.');
        }
        let now: Act | undefined;
        try {
            now = await reviewed(call, view(), source);
        } catch (error) {
            return refused(error instanceof Error ? error.message : String(error));
        }
        if (now?.plan === undefined) {
            return refused('What this would do could not be read again.');
        }
        if (same(plan, now.plan)) {
            return await source.run(call, answer, ...given);
        }
        const { exact, ...open } = now;
        const next = await asked({
            ...open,
            body: 'This changed since you were asked. Here is what it would do now.',
            consequences: exact?.map((text) => ({ text })) ?? now.consequences,
        });
        return next === undefined
            ? refused('It changed since you were asked.')
            : await run(now.call, next, ...given);
    };
    return {
        ask: asked,
        holds: (call: Call): boolean =>
            source.plan !== undefined && REMOVING.has(call.name) && needOf(call) === '',
        run,
    };
}
