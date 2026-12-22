import { realKernel } from '@spwn/core/engine/system';
import { declared } from '@spwn/engine/declared';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// value: the reference of the commands, as the repository holds it.
const page = fileURLToPath(new URL('../../../../../docs/reference/commands.md', import.meta.url));

// value: each row of the reference's tables, by the call its command asks first, and whether it offers `--plan`.
function rowsOf(text: string): readonly (readonly [string, boolean])[] {
    const rows: (readonly [string, boolean])[] = [];
    for (const line of text.split('\n')) {
        const cells = line.split('|').map((cell) => cell.trim());
        const call = /^`(?<call>[a-z-]+\.[a-z-]+)`/u.exec(cells[2] ?? '')?.groups?.call;
        if (call !== undefined) {
            rows.push([call, (cells[5] ?? '').includes('`--plan`')]);
        }
    }
    return rows;
}

describe('reference', () => {
    // invariant: SMOKE-REAL's F5 (plan amendment 108 (d)): the reference offers `--plan` only on a command whose call
    // the program declares with a plan, so no `--plan` it offers is refused "it has no plan".
    test('the commands reference offers --plan only on a call the program declares with a plan', () => {
        // Given - the calls the program declares, and the rows of the reference that offer --plan
        const kernel = realKernel(() => {
            throw new Error('the proof ends no process');
        });
        const plans = new Map(declared(kernel).map((one) => [one.meta().name, one.meta().plans]));
        const rows = rowsOf(readFileSync(page, 'utf8'));

        // Then - the reference has its rows, and none offers --plan on a call with no plan
        expect([
            rows.length > 50,
            rows
                .filter(([call, offers]) => offers && plans.get(call) !== true)
                .map(([call]) => call),
        ]).toStrictEqual([true, []]);
    });

    test('each failure of the reference says the exit a command that ends on it takes', () => {
        // Given - the rows of its failures, each its code and its exit
        const rows = [
            ...readFileSync(page, 'utf8').matchAll(
                /^\| \[?`(?<code>[a-z0-9.-]+)`(?:\]\([^)]*\))? +\| (?<exit>\d?) +\|/gmu,
            ),
        ].map(({ groups }) => [groups?.code, groups?.exit] as const);

        // Then - none is empty, one only ever met inside another included
        expect(rows.length).toBeGreaterThan(300);
        expect(rows.filter(([, exit]) => exit !== '1' && exit !== '2')).toStrictEqual([]);
        expect(new Map(rows).get('engine.switch-unread')).toBe('1');
    });
});
