import { isObject, listOf, numberOf, textOf } from './fleet/asked.ts';
import { failureOf } from './watched.ts';
import type { Told } from './watched.ts';

// value: one fact as `facts.watch` tells it (packages/core/engine/facts/contract/facts.ts, `Told`): the engine's own key, its
// value: revision, when its read began, whether an act crossed that read, and what the read answered or how it failed.
type Changed = {
    readonly at: number;
    readonly key: string;
    readonly rev: number;
    readonly stale: boolean;
    readonly told: Told;
};

// value: one message of the watch, as this window reads it.
export type Change = {
    readonly epoch: string;
    readonly facts: readonly Changed[];
    readonly gone: readonly string[];
    readonly keys?: readonly string[];
    readonly whole: boolean;
};

const textsOf = (value: unknown): readonly string[] =>
    Array.isArray(value) ? value.filter((one) => typeof one === 'string') : [];

function changedOf(value: unknown): readonly Changed[] {
    const [key, rev, at] = [textOf(value, 'key'), numberOf(value, 'rev'), numberOf(value, 'at')];
    if (!isObject(value) || key === undefined || rev === undefined || at === undefined) {
        return [];
    }
    const told: Told =
        value.failure === undefined
            ? { answer: value.answer, kind: 'answer' }
            : failureOf(value.failure);
    return [{ at, key, rev, stale: value.stale === true, told }];
}

/** One message of `facts.watch`, or none when this window cannot read it. */
export function changeOf(answer: unknown): Change | undefined {
    const [epoch, facts] = [textOf(answer, 'epoch'), listOf(answer, 'facts')];
    if (epoch === undefined || !Array.isArray(facts)) {
        return undefined;
    }
    const keys = listOf(answer, 'keys');
    return {
        epoch,
        facts: facts.flatMap(changedOf),
        gone: textsOf(listOf(answer, 'gone')),
        ...(keys === undefined ? {} : { keys: textsOf(keys) }),
        whole: listOf(answer, 'whole') === true,
    };
}
