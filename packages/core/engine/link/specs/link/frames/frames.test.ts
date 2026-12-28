import { bind } from '../../../../../kernel/call/call.ts';
import type { Reads } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { assertShown } from '../../../../device/__tests__/device/answers.ts';
import { unpaired } from '../../../../device/contract/modes.ts';
import { counted, forge, served } from '../../../__tests__/link/forged.ts';
import { askHere, join, newMacOf, outcome, pairOf } from '../../../__tests__/link/linktest.ts';
import { asked, code, document, pairedBuilds, peerOf } from '../../../__tests__/link/reading.ts';
import { note } from '../../../__tests__/link/specimen.ts';
import { badFrame, local } from '../../../contract/link.ts';

describe('frames', () => {
    // invariant: a frame that says it is local, or which device it comes from, is refused whole at the door.
    test('testAFrameThatSaysWhereItComesFromIsRefused', async () => {
        // Given - a and b joined
        const [a, b] = await pairedBuilds();
        const [ab] = await join(a, b);

        // When - three frames that say where they come from are served at b
        const codes: string[] = [];
        for (const frame of [
            '{"call":"whoami.read","input":{},"far":false}',
            '{"call":"whoami.read","input":{},"local":true}',
            `{"call":"whoami.read","input":{},"from":"${b.line}"}`,
        ]) {
            const answer = await served(b, a.line, frame);
            codes.push(answer.failure?.code ?? '');
        }

        // Then - each is a bad frame, and no handler ran
        expect(ab.refused).toBeUndefined();
        expect(codes).toStrictEqual([badFrame.code, badFrame.code, badFrame.code]);
        expect(b.ran.names()).toStrictEqual([]);
    });

    // invariant: who asks is the key the transport proved, known by the name this Mac's book gave it: a far Mac cannot
    // ask under another device's name, and a key no book holds is refused before anything is read.
    test('testAFarMacAsksUnderItsOwnNameAlone', async () => {
        // Given - a and b joined, and laptop paired at b
        const [a, b] = await pairedBuilds();
        const c = await newMacOf('laptop', '0.42.0');
        await pairOf(b, c);
        const [ab] = await join(a, b);

        // When - a asks who it is, a stranger says hello at b, and a's key names itself laptop
        const read = await document(a, ab, 'whoami.read');
        const stranger = await newMacOf('stranger', '0.42.0');
        const greeted = await b.link.greet(background(), stranger.line, new Uint8Array());
        const [type = '', blob = ''] = a.line.split(' ');
        const renamed = await forge(
            a,
            b,
            { input: '{}', name: 'whoami.read' },
            `${type} ${blob} laptop`,
        );

        // Then - b reads a as studio both times, and refuses the stranger as unpaired
        expect(read).toBe('{"device":"studio"}');
        expect(code(greeted.refused)).toBe(unpaired.code);
        expect(renamed.document).toBe('{"device":"studio"}');
    });

    // invariant: a call not marked far is refused at the door before its handler runs, whatever the device was paired
    // for, and so is a call of the book.
    test('testALocalCallIsNeverReachedThroughTheLink', async () => {
        // Given - a and b joined
        const [a, b] = await pairedBuilds();
        await join(a, b);

        // When - a local call and two calls of the book are written by hand at b
        const codes: string[] = [];
        for (const name of ['notes.reset', 'devices.forget', 'devices.list']) {
            const answer = await forge(a, b, { input: '{"device":"studio"}', name });
            codes.push(answer.failure?.code ?? '');
        }
        const shown = await askHere(b.devices, 'devices.show', { device: 'studio' });

        // Then - each is local, no handler ran, and the book still holds studio
        expect(codes).toStrictEqual([local.code, local.code, local.code]);
        expect(b.ran.names()).toStrictEqual([]);
        expect(shown.error).toBeUndefined();
    });

    // invariant: a far call whose input names a path of the Mac that answers is refused at the door as `link.local`
    // before its handler runs, on a channel the device was paired for, with the word given at the door or not, and so is
    // an input that does not read; the same call naming no path of this Mac is answered, accuses nobody, and asked at
    // this Mac it runs as it always did.
    test('testAPathOfThisMacIsNeverReachedThroughTheLink', async () => {
        // Given - two equal builds that both answer a far fetch whose input may name a path of the Mac that answers
        const fetched: string[] = [];
        const fetchInput = {
            from: { help: 'a path of this Mac, or shelf:<note>', how: 'argument', path: true },
        } as const;
        const declared: Reads<typeof fetchInput, { readonly text: string }> = {
            answers: note,
            errors: [],
            example: 'files fetch shelf:milk',
            far: true,
            here: (input) => !input.from.startsWith('shelf:'),
            inputs: fetchInput,
            mark: 'reads',
            name: 'files.fetch',
            summary: 'Fetch a file, or a note of a shelf.',
        };
        const fetch = bind(declared, async (_context, input) => {
            fetched.push(input.from);
            return await Promise.resolve({ text: input.from });
        });
        const a = await newMacOf('studio', '0.42.0', { adds: [fetch] });
        const b = await newMacOf('mini', '0.42.0', { adds: [fetch] });
        await pairOf(a, b);
        await pairOf(b, a);
        const [ab] = await join(a, b);

        // When - a fetches a note, then writes four inputs by hand, then one with the word given at the door
        const out = await a.link.ask(background(), peerOf(ab), declared, { from: 'shelf:milk' });
        const codes: string[] = [];
        for (const input of [
            '{"from":"/proof/someone/Documents/report.pdf"}',
            '{"from":"report.pdf"}',
            '{}',
            '{"from":1}',
        ]) {
            const answer = await forge(a, b, { input, name: 'files.fetch' });
            codes.push(answer.failure?.code ?? '');
        }
        const withWord = await served(
            b,
            a.line,
            counted(a, b, { input: '{"from":"/proof/someone/.zshrc"}', name: 'files.fetch' }),
            given(background()),
        );
        const throughTheLink = [...fetched];
        const here = await outcome(
            fetch.invoke(background(), '{"from":"/proof/someone/Documents/report.pdf"}'),
        );

        // Then - the note was fetched alone, every path refused as local, nobody accused, and the call runs here
        expect([out, here]).toStrictEqual([{ text: 'shelf:milk' }, undefined]);
        expect([...codes, withWord.failure?.code]).toStrictEqual(
            Array.from({ length: 5 }, () => local.code),
        );
        expect(b.tried.devices()).toStrictEqual([]);
        expect(throughTheLink).toStrictEqual(['shelf:milk']);
    });

    // invariant: a frame that reaches nothing this Mac holds accuses nobody: a call this Mac does not have, a far call of
    // a channel the device was not paired for, a frame refused whole, a far call asked as a build asks it, and a key no
    // book holds. A frame that names a call answered at this Mac alone is told once per frame, as the device the proved
    // key is, under the book's name and fingerprint, whatever name its key line gives itself.
    test('testOnlyACallAnsweredHereAloneSaysADeviceTried', async () => {
        // Given - b lets a in for the weather alone, and a asked the weather
        const a = await newMacOf('studio', '0.42.0');
        const b = await newMacOf('mini', '0.42.0');
        const stranger = await newMacOf('stranger', '0.42.0');
        await pairOf(a, b);
        await pairOf(b, a, 'weather');
        const [ab] = await join(a, b);
        const weatherRead = await asked(a, ab, 'weather.read');
        const serve = async (
            line: string,
            name: string,
            input: string,
            extra = '',
        ): Promise<void> => {
            const frame = counted(a, b, { input, name });
            await served(b, line, extra === '' ? frame : `{${extra},${frame.slice(1)}`);
        };

        // When - five frames that reach nothing here are served, then two that name calls of this Mac alone
        await serve(a.line, 'notes.erase', '{}');
        await serve(a.line, 'notes.read', '{}');
        await serve(a.line, 'notes.reset', '{}', '"local":true');
        await serve(a.line, 'devices.forget', '{"device":"studio"}', `"from":"${b.line}"`);
        await serve(stranger.line, 'notes.reset', '{}');
        const before = b.tried.devices();
        const [type = '', blob = ''] = a.line.split(' ');
        await serve(a.line, 'notes.reset', '{}');
        await serve(`${type} ${blob} laptop`, 'devices.forget', '{"device":"studio"}');
        const shown = await askHere(b.devices, 'devices.show', { device: 'studio' });
        assertShown(shown.out);
        const { fingerprint } = shown.out;

        // Then - nobody was accused by the first five, and studio twice by the last two, under the book's print
        expect(weatherRead).toBeUndefined();
        expect(before).toStrictEqual([]);
        expect(b.tried.devices().map((row) => [row.name, row.fingerprint])).toStrictEqual([
            ['studio', fingerprint],
            ['studio', fingerprint],
        ]);
        expect(b.ran.names()).toStrictEqual(['weather.read']);
    });
});
