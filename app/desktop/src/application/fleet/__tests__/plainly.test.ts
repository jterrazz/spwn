import { describe, expect, test } from 'vitest';

import { actOf } from '../acts.ts';
import { plainly } from '../plainly.ts';
import type { Plan } from '../plan.ts';
import { servedOf } from '../read.ts';
import { call, engine, unservedFile } from './engine.ts';

const script =
    'run the install script of @spwn/ruff, fetched from https://ruff.example, of the plugin sha256:1';
const plan: Plan = {
    digest: '6f5f',
    steps: [script, 'open port 8080'],
    holds: {
        file: '@spwn/developer',
        parts: [
            { plugin: '@spwn/ruff', says: script, script: true },
            { root: true, says: 'open port 8080' },
        ],
    },
};

describe('plainly', () => {
    test('each thing a plan does is one plain line, with who runs a script and who needs an administrator', () => {
        // Given - a script of a plugin and a step that runs as root
        const lines = plainly(plan);

        // Then - no address, no digest, no command
        expect(lines).toStrictEqual([
            { text: 'Install ruff with its own install script' },
            { text: 'Open port 8080 · needs administrator rights', tone: 'warn' },
        ]);
    });

    test('a plan said only in sentences is left as the engine says it', () => {
        // Given - no parts, then fewer parts than steps
        const none = plainly({ digest: '1', steps: ['a step'] });
        const fewer = plainly({
            digest: '1',
            steps: ['a step', 'another'],
            holds: { file: undefined, parts: [{ says: 'a step' }] },
        });

        // Then - nothing is summed up
        expect([none, fewer]).toStrictEqual([undefined, undefined]);
    });

    test('the question calls the computer by its name and keeps the exact steps', () => {
        // Given - a computer whose name is not its id
        const devices = engine.devices.map((device) => ({
            ...device,
            machines: (servedOf(device.machines) ?? []).map((one) => ({
                ...one,
                name: `The ${one.id}`,
            })),
        }));
        const act = actOf(
            call('machinefile.apply', { machines: ['development-linux'] }),
            {
                ...engine,
                devices,
                machinefiles: {
                    'development-linux': { ...unservedFile('development-linux'), plan },
                },
            },
            () => true,
        );

        // Then - the name for the owner, the id for the call
        expect(act.title).toBe('Apply its Machinefile to The development-linux?');
        expect(act.exact).toStrictEqual(plan.steps);
        expect(act.call.inputs.machines).toStrictEqual(['development-linux']);
    });
});
