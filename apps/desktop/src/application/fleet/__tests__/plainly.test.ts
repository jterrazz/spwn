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
        const lines = plainly(plan, []);

        // Then - no address, no digest, no command
        expect(lines).toStrictEqual([
            { text: 'Install ruff with its own install script' },
            { note: 'needs administrator rights', text: 'Open port 8080', tone: 'warn' },
        ]);
    });

    test('a program is called as the Library calls it, and a version nobody chose is said so', () => {
        // Given - a titled plugin, one with no title, and the same install with and without an administrator
        const [entry] = engine.library;
        const git = { plugin: '@spwn/git', says: 'x', version: 'chosen at install' };
        const parts = [
            { ...git, root: true as const },
            git,
            { plugin: '@spwn/job-workspace', says: 'y' },
        ];
        const titled = entry && {
            ...entry,
            kind: 'plugin' as const,
            name: '@spwn/git',
            title: 'Git',
        };
        const lines = plainly(
            { ...plan, steps: [], holds: { file: undefined, parts } },
            titled ? [titled] : [],
        );

        // Then - each is a sentence, and the mark of an administrator is never folded into the other line
        expect(lines).toStrictEqual([
            {
                note: 'needs administrator rights',
                text: 'Install Git, version chosen at install',
                tone: 'warn',
            },
            { text: 'Install Git, version chosen at install' },
            { text: 'Install Job workspace' },
        ]);
    });

    test('a plan said only in sentences is left as the engine says it', () => {
        // Given - no parts, then fewer parts than steps
        const none = plainly({ digest: '1', steps: ['a step'] }, []);
        const fewer = plainly(
            {
                digest: '1',
                steps: ['a step', 'another'],
                holds: { file: undefined, parts: [{ says: 'a step' }] },
            },
            [],
        );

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
            call('machinefile.apply', { machines: ['domekitchen-linux'] }),
            {
                ...engine,
                devices,
                machinefiles: {
                    'domekitchen-linux': { ...unservedFile('domekitchen-linux'), plan },
                },
            },
            () => true,
        );

        // Then - the name for the owner, the id for the call
        expect(act.title).toBe('Apply its Machinefile to The domekitchen-linux?');
        expect(act.body).toBe(
            'Spwn runs these steps, and nothing else. Marked steps need administrator rights inside The domekitchen-linux, never on this Mac.',
        );
        expect([act.exact, act.file]).toStrictEqual([plan.steps, '@spwn/developer']);
        expect(act.call.inputs.machines).toStrictEqual(['domekitchen-linux']);
    });
});
