import { component } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Button } from '../button.tsx';

const still = (): void => undefined;

async function drawn(ui: ReactElement): Promise<string> {
    const result = await component.render(ui);
    return result.html.text;
}

describe('button', () => {
    test('a button carries its weight and size as the classes the design measures', async () => {
        // Given - a secondary, a primary small, a danger disabled and a quiet button
        const secondary = await drawn(<Button press={still}>Stop</Button>);
        const primary = await drawn(
            <Button press={still} small weight="primary">
                Spawn
            </Button>,
        );
        const danger = await drawn(
            <Button disabled press={still} weight="danger">
                Delete
            </Button>,
        );
        const quiet = await drawn(
            <Button label="Copy the command" press={still} weight="quiet">
                Copy
            </Button>,
        );

        // Then - each is a real button of type button, under the demo's classes
        expect([secondary, primary, danger, quiet]).toStrictEqual([
            '<button class="btn" type="button">Stop</button>',
            '<button class="btn pri sm" type="button">Spawn</button>',
            '<button class="btn dng" disabled="" type="button">Delete</button>',
            '<button aria-label="Copy the command" class="btn ghost" type="button">Copy</button>',
        ]);
    });
});
