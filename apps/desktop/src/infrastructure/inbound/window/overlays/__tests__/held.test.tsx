import { button, component } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { spawnOf, useLayering } from '../held.ts';
import { aroundIn, fleetOf } from './world.ts';

async function ownership(): Promise<void> {
    // Given - two request tokens competing for the same sheet
    const spawn = spawnOf(aroundIn(fleetOf()));
    const first = Symbol('first');
    const second = Symbol('second');
    const accepted: string[] = [];
    const record = (action: string, allowed: boolean): void => {
        if (allowed) {
            accepted.push(action);
        }
    };

    function Host(): ReactElement {
        const { shown } = useLayering();
        const press = (): void => {
            const start = (request: symbol) =>
                shown({ kind: 'spawn', spawn: { ...spawn, request } });
            record('start first', start(first));
            record('open pairing', shown({ kind: 'pair' }));
            record('dismiss', shown(null));
            record('replace first', start(second));
            record('finish first', shown(null, first));
            record('start second', start(second));
            record('late success', shown(null, first));
            record('late refusal', shown({ kind: 'spawn', spawn }, first));
            record('finish second', shown(null, second));
            record('duplicate success', shown(null, second));
        };
        return (
            <button onClick={press} type="button">
                Submit
            </button>
        );
    }

    // When - try to replace, dismiss and complete the requests in a single press
    await component.render(<Host />, async (visitor) => {
        await visitor.click(button('Submit'));
    });

    // Then - only the current token can finish its request and each finish counts once
    expect(accepted).toStrictEqual([
        'start first',
        'finish first',
        'start second',
        'finish second',
    ]);
}

describe('held', () => {
    test('only the current request can settle once, even before a render', ownership);
});
