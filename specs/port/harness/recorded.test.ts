import { existsSync } from 'node:fs';

import { heldTo } from '../../__setup__/sum.ts';
import { compare, normalized, ownHome, withoutOperations } from '../__setup__/differential.ts';
import { frozen, recorded } from '../__setup__/frozen.ts';
import { folders, none, refusal, scripted, status, unknown } from './__setup__/scripted.ts';

const made = folders();

afterAll(made.clean);

function operation(state: string): string {
    return `{"operation":{"by":"owner","call":"images.update","cancellable":true,"id":"0f3a","label":"Fetching base","started":0,"state":"${state}","steps":[],"target":{"kind":"image","name":"base"}}}`;
}

function said(pid: string, since: string): string {
    return `{"answer":{"open":true,"pid":${pid},"since":${since},"socket":"/tmp/h/s"}}\n`;
}

// value: a refusal whose repair shows a command.
function shown(command: string): string {
    return `{"failure":{"code":"call.unknown","repair":"run \`${command}\`"}}\n`;
}

describe('recorded', () => {
    test('an answer names its home as the recording does, and the status what no two engines share as it does', () => {
        // Given - a status told by an engine in its own home
        const told = normalized(
            status,
            '{"answer":{"open":true,"pid":4242,"since":"2026-12-02T03:00:00Z","socket":"/tmp/h/.local/state/spwn-next/engine.sock"}}\n',
            '/tmp/h',
        );

        // Then - the recording's own words
        expect(told).toBe(
            `{"answer":{"open":true,"pid":0,"since":"0001-01-01T00:00:00Z","socket":"${ownHome}/.local/state/spwn-next/engine.sock"}}\n`,
        );
    });

    test('a restart names the process it answers as the recording does, which no two engines share', () => {
        // Given - a restart told by an engine of its own process
        const told = normalized(
            '{"call":"engine.restart","input":{}}',
            '{"answer":{"pid":4242}}\n',
            '/tmp/h',
        );

        // Then - the recording's own words
        expect(told).toBe('{"answer":{"pid":0}}\n');
    });

    test('the operation lines an engine tells before its answer are dropped in one place, and its each, answer and failure still compared', () => {
        // Given - an act that lasts refused after two operation lines, one answered after them, and a line whose text alone names an operation
        const act = '{"call":"images.update","input":{"name":"base"}}';
        const failure = '{"failure":{"code":"image.no-image"}}';
        const each = '{"each":{"says":"an operation"}}';
        const refusedAct = `${operation('queued')}\n${operation('failed')}\n${failure}\n`;
        const answeredAct = `${operation('running')}\n${each}\n{"answer":{"made":true}}\n`;

        // Then - the differential and the replay read the same lines, the operation's alone left out
        expect([
            normalized(act, refusedAct, '/tmp/h'),
            normalized(act, answeredAct, '/tmp/h'),
            withoutOperations(refusedAct),
            withoutOperations(`${each}\n`),
        ]).toStrictEqual([
            `${failure}\n`,
            `${each}\n{"answer":{"made":true}}\n`,
            `${failure}\n`,
            `${each}\n`,
        ]);
    });

    test('a status whose process or moment has no shape of its own is compared as it is told', () => {
        // Given - the reader's attack: a port telling a pid of no process and a moment that is no time
        const shaped = [
            ['-1', '"2026-12-02T03:00:00Z"'],
            ['"4242"', '"2026-12-02T03:00:00Z"'],
            ['4242', '"yesterday"'],
            ['4242', '"2026-12-02T03:00:00.123Z"'],
            ['4242', '"2026-13-45T03:00:00Z"'],
        ].map(([pid = '', since = '']) => normalized(status, said(pid, since), '/tmp/h'));

        // Then - each stays as told, its home alone written aside
        expect(shaped).toStrictEqual([
            said('-1', '"2026-12-02T03:00:00Z"').replace('/tmp/h', ownHome),
            said('"4242"', '"2026-12-02T03:00:00Z"').replace('/tmp/h', ownHome),
            said('4242', '"yesterday"').replace('/tmp/h', ownHome),
            said('4242', '"2026-12-02T03:00:00.123Z"').replace('/tmp/h', ownHome),
            said('4242', '"2026-13-45T03:00:00Z"').replace('/tmp/h', ownHome),
        ]);
    });

    test('an oracle recorded once answers frozen as it answered, and a line it was never asked as no answer', async () => {
        // Given - the oracle's answers recorded, then the same lines asked of the frozen fixture and of the port
        const file = made.fixture();
        const told = { [status]: '{"answer":{"open":true}}\n', [unknown]: refusal };
        const live = recorded(scripted(told, ['a folder 700']), file);
        const first = await compare(
            [status, unknown],
            live,
            scripted(told, ['a folder 700']),
            none,
        );
        live.keep();
        const again = await compare(
            [status, unknown],
            frozen(file),
            scripted(told, ['a folder 700']),
            none,
        );
        const added = '{"call":"engine.quit","input":{}}';
        const later = await compare(
            [added],
            frozen(file),
            scripted({ [added]: refusal }, ['a folder 700']),
            none,
        );

        // Then - the frozen oracle agrees with the port as the live one did, and refuses what it never answered
        expect([first.differences, again.differences, again.told]).toStrictEqual([
            [],
            [],
            first.told,
        ]);
        expect(later.differences).toStrictEqual([
            `engine.quit: the oracle told the frozen oracle was never asked ${added}, the port told {"failure":{"code":"call.unknown"}}`,
        ]);
    });

    test('a command shown under the name of the program is the bare one of the oracle, and any other word still differs', async () => {
        // Given - an oracle that shows a command bare, a port that names itself, and one that shows another command
        const oracle = { [unknown]: shown('machines list') };
        const named = { [unknown]: shown('spwn-next machines list') };
        const other = { [unknown]: shown('spwn-next machines show') };

        // Then - the first passes, and the second is told
        const alike = await compare([unknown], scripted(oracle), scripted(named), none);
        const unlike = await compare([unknown], scripted(oracle), scripted(other), none);
        expect([alike.differences.length, unlike.differences.length]).toStrictEqual([0, 1]);
    });

    test('a recording writes nothing as it ends, and an oracle or a fixture whose sum is not the one kept is refused', async () => {
        // Given - the reader's attack: a red run recorded, and another program standing for the oracle
        const file = made.fixture();
        const live = recorded(scripted({ [unknown]: refusal }), file);
        const red = await compare([unknown], live, scripted({ [unknown]: '' }), none);
        const kept = { fixture: 'f'.repeat(64), source: '0'.repeat(64) };

        // Then - the red run left no fixture, and each sum not kept is named
        expect([red.differences.length, existsSync(file)]).toStrictEqual([1, false]);
        expect([
            heldTo(kept, { source: '0'.repeat(64) }),
            heldTo(kept, { source: '1'.repeat(64) }),
            heldTo(kept, { fixture: 'e'.repeat(64) }),
        ]).toStrictEqual([
            [],
            [
                `the oracle's files sum to ${'1'.repeat(64)}, not to ${'0'.repeat(64)}, the sum of its Go at c4ea7bd6c`,
            ],
            [
                `the fixture sums to ${'e'.repeat(64)}, not to ${'f'.repeat(64)}, the sum its last recording kept`,
            ],
        ]);
    });
});
