import { marshal } from '../../../../kernel/call/json.ts';
import type { Found } from './facts.ts';

// value: how a date begins, as every answer writes one.
const dates = /^\d{4}-/u;

// value: what an answer or a failure says, to tell whether it changed.
// invariant: the date an answer carries is no change of it. An hour of the day it carries under the same name, as the one
// of the upkeep, is.
export function words({ answer, failure }: Found, crossed: boolean): string {
    const dated =
        typeof answer === 'object' &&
        answer !== null &&
        'at' in answer &&
        dates.test(String(answer.at));
    const said = dated ? { ...answer, at: '' } : answer;
    return `${String(crossed)} ${failure === undefined ? marshal(said) : failure.message}`;
}
