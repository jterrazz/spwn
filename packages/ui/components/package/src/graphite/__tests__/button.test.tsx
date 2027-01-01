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
            '<button class="jd-button btn" data-size="md" data-variant="secondary" type="button">Stop</button>',
            '<button class="jd-button btn pri sm" data-size="sm" data-variant="primary" type="button">Spawn</button>',
            '<button class="jd-button btn dng" data-size="md" data-variant="danger" disabled="" type="button">Delete</button>',
            '<button aria-label="Copy the command" class="jd-button btn ghost" data-size="md" data-variant="quiet" type="button">Copy</button>',
        ]);
    });
});
