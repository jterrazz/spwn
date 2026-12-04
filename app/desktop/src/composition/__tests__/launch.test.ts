import { describe, expect, test } from 'vitest';

import type { Mac, Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { demoEngine } from '../../infrastructure/outbound/demo/demo.ts';
import { chosen, launched, starting } from '../launch.ts';
import type { Demo } from '../launch.ts';

describe('launch', () => {
    test('a release draws the engine and reads no word of its launch', () => {
        // Given - a release started with every word a build of development reads
        const launch = launched('release', [
            '--source',
            'demo',
            '--variant',
            'failed',
            '--page',
            'os/overview',
            '--collapsed',
            '--find',
            'linux',
        ]);

        // Then - none of them is read: the engine of this tree, which the app starts, where the shell kept the desktop
        expect(launch).toStrictEqual({
            collapsed: false,
            page: undefined,
            sought: undefined,
            variant: 'drawn',
            source: 'engine',
        });
    });

    test('a build of development with no word draws the demo as drawn', () => {
        // Given - a build of development started with no word of its own
        const launch = launched('dev', []);

        // Then - nothing is asked for but the demo
        expect(launch).toStrictEqual({
            collapsed: false,
            page: undefined,
            sought: undefined,
            variant: 'drawn',
            source: 'demo',
        });
    });

    test('a build of development reads its source, its variant, its page, its bar and what Find seeks, and no unknown variant', () => {
        // Given - a launch that asks for each, and one that asks for a variant the demo has not
        const asked = launched('dev', [
            '--source',
            'engine',
            '--variant',
            'failed',
            '--page',
            'os/overview',
            '--collapsed',
            '--find',
            'linux',
        ]);
        const unknown = launched('dev', ['--variant', 'broken', '--source', 'elsewhere']);

        // Then - each word is read, and what is unknown falls back to the demo as drawn
        expect(asked).toStrictEqual({
            collapsed: true,
            page: 'os/overview',
            sought: 'linux',
            variant: 'failed',
            source: 'engine',
        });
        expect(unknown.variant).toBe('drawn');
        expect(unknown.source).toBe('demo');
        expect(launched('dev', ['--source', 'replaced']).source).toBe('demo');
    });

    test('a shell started by a launch says the page asked once, then what it kept', () => {
        // Given - a shell that kept a page and a width, started on another page
        const kept = JSON.stringify({ page: 'machine/overview', width: 300 });
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => kept,
            system: 'macos',
        };
        const started = starting(shell, launched('dev', ['--page', 'agent/overview']));

        // Then - the first read opens the page asked and keeps the rest, and the next is the shell's own
        expect(JSON.parse(started.kept() ?? '')).toStrictEqual({
            collapsed: false,
            page: 'agent/overview',
            width: 300,
        });
        expect(started.kept()).toBe(kept);
        expect(starting(shell, launched('dev', []))).toBe(shell);
        expect(starting(shell, launched('dev', ['--find', 'linux'])).sought).toBe('linux');
    });

    test('the demo a launch draws is handed what the shell read of this Mac', () => {
        // Given - a shell that read an Apple silicon Mac, and a demo that keeps what it is handed
        const mac: Mac = { chip: 'apple', free: 64_000_000_000 };
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            mac,
            system: 'macos',
        };
        const handed: (Mac | undefined)[] = [];
        const demo: Demo = (_variant, read) => {
            handed.push(read.mac);
            return demoEngine('drawn', [], {}, { allow: () => undefined });
        };

        // When - a build of development is launched on the demo
        chosen(launched('dev', []), demo, { shell, work: working(() => undefined) });

        // Then - the demo was handed that Mac
        expect(handed).toStrictEqual([mac]);
    });

    test('a release draws the step This Mac from what the shell read, through the engine it starts', () => {
        // Given - a shell that read an Apple silicon Mac with too little room, and a release, which is handed no demo,
        // its process reached by a double that keeps the calls asked and answers none
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            mac: { chip: 'apple', free: 21_000_000_000 },
            system: 'macos',
        };
        const asked: string[] = [];
        const engine = chosen(launched('release', []), undefined, {
            shell,
            transport: (call) => {
                asked.push(call);
                return () => undefined;
            },
            work: working(() => undefined),
        });

        // When - the Guide is read on its step This Mac
        let heard: unknown;
        engine.read('around/guide/this-mac', {}, (answer) => {
            heard = answer.state === 'read' ? answer.document.blocks[0] : answer;
        });

        // Then - the step says the room is short, as the shell read it, and the engine was asked its hypervisor
        expect(heard).toMatchObject({
            on: { badge: { text: '21 GB free, 50 GB needed', tone: 'warn' } },
        });
        expect(asked).toStrictEqual(['hypervisor.show']);
    });
});
