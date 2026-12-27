import type { Planned, Step } from '../../../application/gateway/engine.ts';
import { refusedOf } from './refused.ts';
import { unreadTree, why } from './unread.ts';
import type { Told } from './watched.ts';

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

// value: one step as the engine said it, or none when it says no words or no list of files.
function stepOf(value: unknown): Step | undefined {
    if (!isObject(value) || typeof value.does !== 'string' || !Array.isArray(value.writes)) {
        return undefined;
    }
    const writes = value.writes.filter((each): each is string => typeof each === 'string');
    return {
        does: value.does,
        root: value.root === true,
        writes,
        ...(typeof value.unknown === 'string' ? { unknown: value.unknown } : {}),
    };
}

/**
 * The plan the engine answered, each step as it said it, none when there is nothing to run, with the digest that
 * names them; a refusal in the window's sentence; or, for an answer this desktop cannot read, a plan with no digest
 * among them, or no engine answering, why no plan is shown, so no word follows it.
 */
export function plannedOf(told: Told): Planned {
    if (told.kind === 'failure') {
        return { state: 'refused', why: refusedOf(told.failure).why };
    }
    if (told.kind !== 'answer') {
        return { state: 'refused', why: unreadTree(told) };
    }
    const answer = isObject(told.answer) ? told.answer : {};
    const read = Array.isArray(answer.steps) ? answer.steps.map(stepOf) : [undefined];
    const { digest } = answer;
    return read.every((step): step is Step => step !== undefined) &&
        typeof digest === 'string' &&
        digest !== ''
        ? { digest, state: 'planned', steps: read }
        : { state: 'refused', why: why(told, 'a plan') };
}
