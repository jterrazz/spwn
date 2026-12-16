import { needed } from '../../../../kernel/confirmation/confirmation.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Changes } from '../../contract/levels.ts';

type Change = Changes[number];
export type Step = {
    readonly machine: string;
    readonly changed: boolean | undefined;
    readonly apply: () => Promise<Change>;
};

export class Review {
    readonly #asked = new Map<string, ReadonlySet<string>>();

    ask(key: string, steps: readonly Step[]): string {
        const affected = steps.filter((step) => step.changed === true).map((step) => step.machine);
        const possible = steps
            .filter((step) => step.changed === undefined)
            .map((step) => step.machine);
        this.#asked.set(key, new Set([...affected, ...possible]));
        const known = affected.length === 0 ? '' : `: ${affected.join(', ')}`;
        const unknown =
            possible.length === 0 ? '' : ` Also possibly affected: ${possible.join(', ')}.`;
        return `${affected.length.toString()} machines affected${known}.${unknown}`;
    }

    check(key: string, steps: readonly Step[]): void {
        const asked = this.#asked.get(key);
        if (
            asked !== undefined &&
            steps.some((step) => step.changed === true && !asked.has(step.machine))
        ) {
            throw needed.of('The affected machines changed. Review the removal again.');
        }
    }

    done(key: string): void {
        this.#asked.delete(key);
    }
}

export async function perform(steps: readonly Step[]): Promise<Changes> {
    const results: Change[] = [];
    for (const { machine, apply } of steps) {
        try {
            results.push(await apply());
        } catch (error) {
            results.push({
                machine,
                status: 'not reached',
                ...(held(error) === undefined ? {} : { code: held(error)?.mode.code ?? '' }),
            });
        }
    }
    return results;
}
