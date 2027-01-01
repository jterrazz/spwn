import { describe, expect, test } from 'vitest';

import type { Job } from '../gateway.ts';
import type { Operation } from '../model.ts';
import { UNSERVED } from '../read.ts';
import { asksAgain, covers, finishSetup, imaged } from '../setup.ts';
import type { Engine } from '../setup.ts';
import { checkedSetup, lookedAgain } from '../stage.ts';
import type { Setup } from '../stage.ts';
import { engine } from './engine.ts';

const guest = { id: 'lab-2', name: 'Lab', state: 'stopped' };
const file = '@spwn/developer';
const tool = { name: '@spwn/ruff', version: '1.0', via: 'uv' };
const job: Job = { file, snapshot: '1', defaults: {}, tools: [tool], packs: [] };
const digest = '0123456789abcdef';
const does = 'install ruff (1.0) with uv for @spwn/ruff';
const claim: Operation = {
    cancellable: true,
    id: 'creating',
    label: 'Creating Lab',
    spawn: true,
    started: 1,
    step: 0,
    stepStarted: UNSERVED,
    steps: [],
    target: 'lab-2',
};
const waits = [{ name: 'Claude', command: 'claude auth login' }];

// value: an engine whose list of computers gets old right after every look at what was approved.
function moving() {
    let old = false;
    const ran: string[] = [];
    const said: Setup[] = [];
    const fleet: Engine = {
        built: () => !old,
        fresh: async () => {
            old = false;
            return await Promise.resolve(true);
        },
        preview: async () =>
            await Promise.resolve({
                digest,
                steps: [does],
                installation: { file, machine: 'lab-2', tools: [tool] },
            }),
        run: async ({ name }) => {
            ran.push(name);
            return await Promise.resolve({
                kind: 'done',
                said: 'In order',
                guests: [{ ...guest, state: 'running' }],
                applied: { digest, file, machine: 'lab-2', steps: [does] },
                checks: { installed: ['ruff'], machine: 'lab-2', ready: true, waits },
            });
        },
        verify: async () => {
            await Promise.resolve();
            old = true;
            said.push({ label: 'looked' });
            return true;
        },
    };
    const approval = {
        alive: () => true,
        before: { ...engine, devices: [] },
        claim,
        guest,
        job,
        name: 'Lab',
        tell: (step: Setup) => {
            said.push(step);
        },
    };
    return { approval, fleet, ran, said };
}

describe('setup', () => {
    test('a list that gets old while the plan is looked at is waited for', async () => {
        // Given - an act answered elsewhere between the last look and the installation
        const { approval, fleet, ran } = moving();
        const end = await finishSetup(fleet, approval);

        // Then - the setup goes on, for nothing it was asked had changed
        expect(end.label).toBe('Ready');
        expect(ran).toStrictEqual(['machines.start', 'machinefile.apply', 'checks.run']);
    });

    test('a computer just created is said to start before anything is looked at', async () => {
        // Given - a setup that begins
        const { approval, fleet, said } = moving();
        await finishSetup(fleet, approval);

        // Then - no moment is left without a word
        expect(said[0]?.label).toBe('Starting');
    });

    test('an image the owner typed drops the preview of the other one', () => {
        // Given - a job read whole before the press
        const foreseen = {
            coverable: true,
            digest,
            gives: { protection: false, scopes: [] },
            notices: [],
            plugins: [],
            steps: [],
            unknown: [],
        };
        const seen = { ...job, foreseen };

        // Then - nothing said of one image stands for another
        expect(imaged(seen, undefined).foreseen).toBe(foreseen);
        expect(imaged(seen, 'debian').foreseen).toBeUndefined();
    });

    test('an image typed over a file of the person is always reviewed after its creation', () => {
        // Given - a file told by its preview alone, and a built-in whose tools the engine lists
        const foreseen = {
            coverable: true,
            digest,
            gives: { protection: false, scopes: [] },
            notices: [],
            plugins: [],
            steps: [],
            unknown: [],
        };
        const own = { ...job, foreseen, previewed: true };
        const typed = imaged(own, 'debian');

        // Then - one press covers the first as it stands, never with another image
        expect([covers(own), asksAgain(own)]).toStrictEqual([true, false]);
        expect([covers(typed), asksAgain(typed)]).toStrictEqual([false, true]);
        expect(asksAgain(imaged({ ...job, foreseen }, 'debian'))).toBe(false);
    });

    test('an installation that stops says so in plain words, and keeps the words of the engine', async () => {
        // Given - an engine that refuses the installation half way
        const { approval, fleet } = moving();
        const said = 'a command failed during planning or installation';
        const run: Engine['run'] = async (call, ...rest) =>
            call.name === 'machinefile.apply'
                ? await Promise.resolve({ kind: 'refused', said })
                : await fleet.run(call, ...rest);
        const end = await finishSetup({ ...fleet, run }, approval);

        // Then - both are there, the plain one first
        expect(end.label).toBe('The installation stopped before its end');
        expect(end.failed).toStrictEqual({ act: 'machinefile.apply', said });
    });

    test('a computer that only waits for a sign-in is ready and says which', () => {
        // Given - everything in place but one account
        const checks = { installed: ['ruff'], machine: 'lab-2', ready: true, waits };
        const setup = checkedSetup({ kind: 'done', said: '1 differs', checks }, 'lab-2');

        // Then - it is ready, with what it waits for beside
        expect(setup).toMatchObject({ label: 'Ready', ready: true, waits });
    });

    test('an account nobody could read keeps a computer ready only when it was waited for', () => {
        // Given - the same look, with and without that wait before it
        const checks = { installed: [], machine: 'lab-2', ready: false, unread: ['Claude'] };
        const ran = { kind: 'done', said: '1 not read', checks } as const;

        // Then - never signed in, never signed out
        expect(checkedSetup(ran, 'lab-2', { waits })).toMatchObject({
            ready: true,
            signed: [],
            waits: [{ name: 'Claude', unknown: true }],
        });
        expect(checkedSetup(ran, 'lab-2').ready).toBeUndefined();
    });

    test('a ready computer looked at again stays ready, and an account the look lost is not known', () => {
        // Given - another check that differs, on a look that says nothing of Claude
        const before = checkedSetup(
            {
                kind: 'done',
                said: '1 differs',
                checks: { installed: ['ruff'], machine: 'lab-2', ready: true, waits },
            },
            'lab-2',
        );
        const wrong = ['disk-used'];
        const checks = { installed: ['ruff'], machine: 'lab-2', ready: false, wrong };
        const ran = { kind: 'done', said: '1 differs', checks } as const;

        // Then - ready, with the other need beside, and nothing changes on a look at another computer
        expect(lookedAgain(ran, 'lab-2', before)).toMatchObject({
            other: wrong,
            ready: true,
            signed: [],
            waits: [{ name: 'Claude', unknown: true }],
        });
        expect(lookedAgain(ran, 'lab-3', before)).toBeUndefined();
    });

    test('a program a look finds missing is not said to be installed', () => {
        // Given - a ready computer that lost one of its two programs, with a sign-in awaited
        const before = {
            awaited: ['Claude'],
            installed: ['ruff', 'jq'],
            label: 'Ready',
            ready: true,
            waits,
        } as const;
        const checks = {
            installed: ['jq'],
            machine: 'lab-2',
            ready: false,
            waits,
            wrong: ['ruff'],
        };
        const after = lookedAgain({ kind: 'done', said: '2 differ', checks }, 'lab-2', before);

        // Then - the other one alone, and the sign-in is still awaited
        expect(after?.installed).toStrictEqual(['jq']);
        expect(after?.other).toStrictEqual(['ruff']);
        expect(after?.awaited).toStrictEqual(['Claude']);
    });
});
