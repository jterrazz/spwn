import { afterEach, expect, test } from 'bun:test';
import path from 'node:path';
import { test, afterEach, expect } from 'vitest';

import { composed, excepted } from '../core/core.js';
import { open } from '../core/engine/memory/memory.js';
import type { Shelf } from '../core/engine/memory/memory.js';
import { serve, told } from '../core/kernel/command.js';
import { given, plain } from '../core/kernel/confirmation.js';
import { bare, folder, replaced } from './world.js';

let shelf: Shelf | undefined;

afterEach(() => {
    shelf?.close();
    shelf = undefined;
});

function program(): {
    calls: ReturnType<typeof composed>;
    excepted: typeof excepted;
    name: string;
    shelf: Shelf;
} {
    const at = folder();
    shelf = open(path.join(at, 'memory.db'));
    shelf.put('engine.asked', '1', '{"call":"engine.status"}');
    return { calls: composed(bare(at), shelf), excepted, name: 'spwn', shelf };
}

// invariant: a reset empties nothing until its own word is typed after `--confirm`: with no word it says what is
// lost and stops, a yes is no word of it, another word is refused, and the memory is as it was each time.
test('a reset asks its own word, and a yes never gives it', async () => {
    const spwn = program();
    const none = await told(spwn, ['reset']);
    expect(none.exit).toBe(2);
    expect(none.refused).toBe(
        'confirmation.word-needed: reset: what the program remembers and fills again by itself',
    );
    const yes = await told(spwn, ['reset', '--yes']);
    expect(yes.refused).toBe('command.bad-usage: spwn memory reset [--confirm reset] [--json]');
    const wrong = await told(spwn, ['reset', '--confirm', 'Reset']);
    expect(wrong.refused).toBe('confirmation.mismatch: Reset');
    expect(spwn.shelf.dump('').length).toBe(1);
    const right = await told(spwn, ['reset', '--confirm', 'reset']);
    expect(right).toEqual({ answered: '{"emptied":["engine.asked"]}\n', exit: 0, refused: '' });
    expect(spwn.shelf.dump('').length).toBe(0);
});

// invariant: on the wire the yes of a face gives no word of a reset either, and no say-so that a name was matched is
// read: the engine alone holds the word typed against the one the call declares.
test('the engine alone matches the word a line carries', async () => {
    const spwn = program();
    const yes = await serve(
        '{"call":"memory.reset","input":{},"confirmed":true,"named":true}',
        spwn.calls,
    );
    expect(yes).toContain('"code":"confirmation.word-needed"');
    const wrong = await serve('{"call":"memory.reset","input":{},"typed":"yes"}', spwn.calls);
    expect(wrong).toContain('"code":"confirmation.mismatch"');
    const reset = spwn.calls.find((one) => one.meta.name === 'memory.reset');
    expect(reset?.invoke(given(plain), '{}')).rejects.toMatchObject({
        mode: { code: 'confirmation.word-needed' },
    });
    expect(spwn.shelf.dump('').length).toBe(1);
    expect(await serve('{"call":"memory.reset","input":{},"typed":"reset"}', spwn.calls)).toBe(
        '{"answer":{"emptied":["engine.asked"]}}',
    );
});

// invariant: a line of the wire writes the letters a page could read as markup by their number, as the engine of
// this tree writes them, so what a face replays is the same letter for letter.
test('a line writes the letters of markup by their number', async () => {
    const calls = composed(replaced(folder()), undefined);
    const told = await serve('{"call":"machines.start","input":{"machine":"<b>&"}}', calls);
    const numbered = ['003c', 'b', '003e', '0026']
        .map((one) => (one.length === 4 ? `\\u${one}` : one))
        .join('');
    expect(told).toContain(`"subject":"${numbered}"`);
});

// invariant: the name typed is held against the name the call acts on, read as the call reads it: a label written
// twice in two cases is one input, the last written, for the guard and for the call alike, and a target beside an
// input that names it already is refused.
test('the name typed is the name acted on, however the keys are written', async () => {
    const calls = composed(replaced(folder()), undefined);
    const twice = '{"call":"machines.delete","input":{"name":"keep","NAME":"lab"},"typed":"keep"}';
    expect(await serve(twice, calls)).toContain('"code":"confirmation.mismatch"');
    const last = '{"call":"machines.delete","input":{"name":"keep","NAME":"lab"},"typed":"lab"}';
    expect(await serve(last, calls)).toContain('"code":"machine.released","type":"refused"');
    expect(await serve(last, calls)).toContain('"subject":"lab"');
    const both = '{"call":"machines.delete","input":{"Name":"lab"},"target":"lab","typed":"lab"}';
    expect(await serve(both, calls)).toContain('"code":"command.two-targets"');
});
