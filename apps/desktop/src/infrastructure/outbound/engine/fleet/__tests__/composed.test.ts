import { describe, expect, test } from 'vitest';

import { changeOf } from '../../../../../application/fleet/composed.ts';
import type { Composing } from '../../../../../application/fleet/composed.ts';
import { actsOf } from '../../watched.ts';
import { heard, last, line, valueOf } from './bench.ts';
import { passed, told } from './told.ts';

const FILE = '@yours/web-app';
const shown = {
    extends: ['@yours/base'],
    file: FILE,
    image: { from: '@yours/base', name: '@spwn/ubuntu-24.04' },
    others: [],
    packs: [],
    plugins: [{ from: FILE, name: '@spwn/git', source: 'spwn', title: 'Git' }],
    protected: { from: FILE, value: true },
    refused: [],
    scopes: { from: FILE, names: ['machines:manage'] },
    size: { cpus: 4, from: FILE },
    sum: '6f5f',
    writable: true,
};

// value: the engine, and the files of its Library by what they are made of.
function composing() {
    const { engine, fleet, timer } = told(undefined, actsOf());
    if (fleet.composing === undefined) {
        throw new Error('this fleet reads no composition');
    }
    const held: Composing = fleet.composing;
    return { composing: held, engine, fleet, timer };
}

describe('composed', () => {
    test('a file is read as its parts, each beside the file that gives it', () => {
        // Given - a page that follows one file
        const { composing: files, engine } = composing();
        const reads = heard(files.of(FILE));

        // When - the engine shows it
        const [asked] = engine.of('machinefile.show');
        asked?.tell(line({ answer: shown }));

        // Then - its base is its parent's, and what it gives is its own
        expect(asked?.input).toStrictEqual({ machinefile: FILE });
        expect(valueOf(last(reads))).toStrictEqual({
            faults: [],
            file: FILE,
            image: { from: '@yours/base', name: '@spwn/ubuntu-24.04' },
            others: [],
            packs: [],
            parents: ['@yours/base'],
            plugins: [{ from: FILE, name: '@spwn/git', source: 'spwn', title: 'Git' }],
            protection: { from: FILE, held: true },
            scopes: { from: FILE, names: ['machines:manage'] },
            size: { cpus: 4, from: FILE },
            sum: '6f5f',
            writable: true,
        });
    });

    test('an answer that lost a list is not read, and never drawn as a file with none', () => {
        // Given - a file whose plugins did not come
        const { composing: files, engine } = composing();
        const reads = heard(files.of(FILE));
        const { plugins: _, ...torn } = shown;

        // When - the engine shows it
        engine.of('machinefile.show')[0]?.tell(line({ answer: torn }));

        // Then - the page says so
        expect(last(reads)?.kind).toBe('unread');
    });

    test('a change is foretold and then made with one input, held to the text that was read', async () => {
        // Given - a plugin to add to the file as it was shown
        const { composing: files, engine, fleet } = composing();
        const call = changeOf({ file: FILE, sum: '6f5f' }, { add: ['@spwn/bun'] });

        // When - its plan is read, then it is written
        const answer = files.foretell(call);
        await passed();
        const [plan] = engine.of('library.change');
        plan?.tell(line({ answer: { steps: ['Add line 7:   - @spwn/bun'], writes: [] } }));
        const foretold = await answer;
        void fleet.run(call, { kind: 'yes' });
        await passed();
        const [, made] = engine.of('library.change');

        // Then - the plan carries no word, and what is made is what was shown
        expect(foretold.kind).toBe('foretold');
        expect(plan?.input).toStrictEqual({ add: ['@spwn/bun'], name: FILE, seen: '6f5f' });
        expect(plan?.word).toStrictEqual({ planned: true });
        expect(made?.input).toStrictEqual(plan?.input);
        expect(made?.word).toStrictEqual({ confirmed: true });
    });

    test('a change of a text nobody read never leaves the window', async () => {
        // Given - a file the engine gave no sum of
        const { composing: files, engine } = composing();
        const call = changeOf({ file: FILE }, { add: ['@spwn/bun'] });

        // When - its plan is asked
        const answer = await files.foretell(call);

        // Then - it is refused here
        expect(answer.kind).toBe('refused');
        expect(engine.of('library.change')).toStrictEqual([]);
    });

    test('what a machine was given is read, and a word nobody knows gives nothing', () => {
        // Given - a machine that may manage and is protected, one shut whose scope nobody could read, and one of a later version
        const answers = [
            { protected: true, scope: 'machines:manage' },
            { door: 'its disk is full', scope: 'unknown' },
            { scope: 'machines:later' },
        ];

        // When - the page of each is read
        const reads = answers.map((answer) => {
            const { composing: files, engine } = composing();
            const read = heard(files.granted('m1'));
            engine.of('machines.show').at(-1)?.tell(line({ answer }));
            return valueOf(last(read));
        });

        // Then - only what is known is said
        expect(reads).toStrictEqual([
            { protection: true, scope: 'machines:manage' },
            { door: 'its disk is full', protection: false, scope: 'unknown' },
            { protection: false },
        ]);
    });

    test('what a machine was given is read again once a file is applied', async () => {
        // Given - the page of a machine that was given nothing
        const { composing: files, engine, fleet } = composing();
        const reads = heard(files.granted('m1'));
        engine
            .of('machines.show')
            .at(-1)
            ?.tell(line({ answer: {} }));

        // When - its file is applied, and gives it a scope
        const before = engine.of('machines.show').length;
        void fleet.run(
            { inputs: { machines: ['m1'], seen: ['6f5f'] }, name: 'machinefile.apply' },
            { kind: 'yes' },
        );
        await passed();
        engine
            .of('machinefile.apply')
            .at(-1)
            ?.tell(line({ answer: { digest: '6f5f', machine: 'm1', steps: [] } }));
        await passed();
        const after = engine.of('machines.show');
        after.at(-1)?.tell(line({ answer: { scope: 'machines:use' } }));

        // Then - the page says it without being opened again
        expect(after.length).toBeGreaterThan(before);
        expect(valueOf(last(reads))).toStrictEqual({ protection: false, scope: 'machines:use' });
    });

    test('a door found shut is asked about again each minute, until it is open', () => {
        // Given - the page of a machine whose connection ended
        const { composing: files, engine, timer } = composing();
        const reads = heard(files.granted('m1'));
        const asked = () => engine.of('machines.show').length;
        const tell = (answer: object) => {
            engine.of('machines.show').at(-1)?.tell(line({ answer }));
        };
        const first = asked();
        tell({ door: 'its connection ended', scope: 'machines:use' });

        // When - a minute passes and the read fails, then another and the door is open, then more
        timer.pass(60_000);
        engine
            .of('machines.show')
            .at(-1)
            ?.tell(line({ failure: { code: 'engine.busy', when: 'it is busy' } }));
        timer.pass(60_000);
        tell({ scope: 'machines:use' });
        const open = asked();
        timer.pass(600_000);

        // Then - the page no longer says it is shut, and nothing is asked any more
        expect([open - first, asked() - open]).toStrictEqual([2, 0]);
        expect(valueOf(last(reads))).toStrictEqual({ protection: false, scope: 'machines:use' });
    });

    test('a page that closes asks nothing more of a shut door', () => {
        // Given - a door found shut
        const { composing: files, engine, timer } = composing();
        const stop = files.granted('m1')(() => undefined);
        engine
            .of('machines.show')
            .at(-1)
            ?.tell(line({ answer: { door: 'its disk is full', scope: 'machines:use' } }));
        const before = engine.of('machines.show').length;

        // When - the page closes, and a minute passes
        stop();
        timer.pass(60_000);

        // Then - the engine is left alone
        expect(engine.of('machines.show')).toHaveLength(before);
    });

    test('only a plain yes is read as a protection, of a machine and of a file', () => {
        // Given - a machine and a file whose protection is a word
        const { composing: files, engine } = composing();
        const machine = heard(files.granted('m1'));
        const file = heard(files.of(FILE));

        // When - both are read
        engine
            .of('machines.show')
            .at(-1)
            ?.tell(line({ answer: { protected: 'yes' } }));
        engine
            .of('machinefile.show')
            .at(-1)
            ?.tell(line({ answer: { ...shown, protected: { from: FILE, value: 'yes' } } }));

        // Then - neither is said to be protected
        expect(valueOf(last(machine))).toStrictEqual({ protection: false });
        expect(valueOf(last(file))).not.toHaveProperty('protection');
    });
});
