import { component } from '@jterrazz/test';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { describe, expect, test } from 'vitest';

import { OperationLine } from '../operation.tsx';

import tokens from '../../../../../../../../ui/components/package/src/graphite/tokens.css?inline';
import parts from '../parts.css?inline';

const SPAWN = [
    { name: 'image', usually: 0.9 },
    { name: 'boot', usually: 2 },
    { name: 'agent', usually: 2.4 },
    { name: 'checks', usually: 2.2 },
];

describe('operation', () => {
    test('an operation is one progressbar of segments as long as each step usually takes, the running one filling', async () => {
        // Given - a spawn in its second step, half through
        const result = await component.render(
            <OperationLine
                at={1}
                done="Done"
                label="Spawning development-linux-2"
                running={0.5}
                steps={SPAWN}
            />,
        );

        // Then - the step done is full, the one running half, the rest empty, its name for a screen reader
        expect(result.html.text).toBe(
            '<div aria-label="Spawning development-linux-2" aria-valuemax="4" aria-valuemin="0" aria-valuenow="1" aria-valuetext="boot" class="segs" role="progressbar"><i class="done" title="image" style="flex: 0.9 1 0%;"><b></b></i><i class="now" title="boot" style="flex: 2 1 0%;"><b style="width: 50%;"></b></i><i title="agent" style="flex: 2.4 1 0%;"><b></b></i><i title="checks" style="flex: 2.2 1 0%;"><b></b></i></div>',
        );
    });

    test('the line is 3 px, 2 px under a name and 8 px in a card', async () => {
        // Given - the three sizes, drawn under the parts' sheet, their heights read by the page
        const result = await component.render((container) => {
            const sheet = document.createElement('style');
            sheet.textContent = `${tokens}\n${parts}`;
            container.append(sheet);
            const host = document.createElement('div');
            container.append(host);
            const root = createRoot(host);
            flushSync(() => {
                root.render(
                    <>
                        <OperationLine at={0} done="Done" label="base" running={0} steps={SPAWN} />
                        <OperationLine
                            at={0}
                            done="Done"
                            label="name"
                            running={0}
                            size="name"
                            steps={SPAWN}
                        />
                        <OperationLine
                            at={0}
                            done="Done"
                            label="card"
                            running={0}
                            size="card"
                            steps={SPAWN}
                        />
                    </>,
                );
            });
            const out = document.createElement('output');
            out.textContent = [...host.querySelectorAll('.segs')]
                .map((line) => getComputedStyle(line).height)
                .join(' ');
            container.append(out);
            return () => {
                root.unmount();
            };
        });

        // Then - each is drawn at its height
        expect(result.html.text).toContain('<output>3px 2px 8px</output>');
    });
});
