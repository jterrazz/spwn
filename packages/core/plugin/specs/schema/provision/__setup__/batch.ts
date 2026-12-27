import { settled } from '@spwn/test/double';
import { AssertionError, ok } from 'node:assert/strict';

import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { bites } from '../../../../../kernel/schema/schema.ts';
import { document } from '../../../../manifest.ts';
import { alternatives } from './alternatives.ts';
import { bricks } from './bricks.ts';
import type { Case } from './cases.ts';
import { trials } from './install.ts';
import type { Machine } from './machine.ts';
import { unconsumed } from './unconsumed.ts';

type Task = { readonly does: string; readonly text: string };

function task(value: unknown): value is Task {
    return (
        typeof value === 'object' &&
        value !== null &&
        'does' in value &&
        typeof value.does === 'string' &&
        'text' in value &&
        typeof value.text === 'string'
    );
}

export async function worker(machine: Machine): Promise<void> {
    await unconsumed(machine);
    const tasks: unknown = await Bun.stdin.json();
    ok(Array.isArray(tasks) && tasks.every(task));
    const results: string[] = [];
    for (const { does, text } of tasks) {
        const trial = trials.get(does) ?? bricks.get(does);
        ok(trial, `no provisioning trial for ${does}`);
        try {
            await trial({ machine, text });
            results.push('');
        } catch (error) {
            if (!(error instanceof AssertionError) && !(error instanceof FailureError)) {
                throw error;
            }
            results.push(error.message);
        }
        settled();
    }
    process.stdout.write(JSON.stringify(results));
}

const previous = new Map<string, string>();

// invariant: the synchronous ledger and the asynchronous installer use the same mutations.
// invariant: run each distinct case and variant once per process. A missing answer or broken worker fails the gate.
export function provisioned(
    examples: readonly Case[],
    workerFile: string,
): (one: Case, text: string) => string {
    const properties = document.properties();
    const tasks = new Map<string, Task>();
    for (const one of examples) {
        for (const claim of one.proves) {
            const property = properties.find((item) => claim === `${item.path} effect`);
            if (property === undefined) {
                continue;
            }
            bites(property, one.given, (text) => {
                const key = JSON.stringify([one.does, text]);
                if (!previous.has(key)) {
                    tasks.set(key, { does: one.does, text });
                }
                return '';
            });
        }
    }
    const changed = alternatives(examples);
    for (const one of changed) {
        const key = JSON.stringify([one.does, one.text]);
        if (!previous.has(key)) {
            tasks.set(key, one);
        }
    }
    if (tasks.size > 0) {
        const input = JSON.stringify([...tasks.values()]);
        const reply = Bun.spawnSync([process.execPath, workerFile], {
            stdin: new TextEncoder().encode(input),
            stderr: 'pipe',
            stdout: 'pipe',
        });
        ok(reply.success, reply.stderr.toString());
        const results: unknown = JSON.parse(reply.stdout.toString());
        ok(Array.isArray(results) && results.length === tasks.size);
        for (const [at, key] of [...tasks.keys()].entries()) {
            const result: unknown = results[at];
            ok(typeof result === 'string');
            previous.set(key, result);
        }
    }
    for (const one of changed) {
        ok(
            (previous.get(JSON.stringify([one.does, one.text])) ?? '') !== '',
            `no change after a valid replacement in ${one.does}`,
        );
    }
    return (one, text) => {
        const result = previous.get(JSON.stringify([one.does, text]));
        ok(result !== undefined, `missing trial for ${one.does}`);
        return result;
    };
}
