import { confirmedRule } from './confirmed.ts';
import type { DeclaredRule, Program } from './declared.ts';
import { pathedRule } from './pathed.ts';
import { plannedRule } from './planned.ts';

export { readsThough } from './confirmed.ts';
export { notAPlace } from './pathed.ts';
export { unplanned } from './planned.ts';

// value: every border judged over the declared calls, in the order of the oracle's catalogue.
export const declaredRules: readonly DeclaredRule[] = [confirmedRule, pathedRule, plannedRule];

// value: what every rule says of a program, by id, the rules that say nothing left out.
export function judgedProgram(
    rules: readonly DeclaredRule[],
    program: Program,
): Readonly<Record<string, readonly string[]>> {
    return Object.fromEntries(
        rules
            .map((rule) => [rule.id, rule.check(program)] as const)
            .filter(([, says]) => says.length > 0),
    );
}
