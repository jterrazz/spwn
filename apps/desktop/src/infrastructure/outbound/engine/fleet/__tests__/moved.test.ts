import { describe, expect, test } from 'vitest';

import { movedOf, stoppedOf } from '../moved.ts';

const TITLES = { '@spwn/git': 'Git', '@spwn/jq': 'jq', '@spwn/node': 'Node.js' };
const asked = (...plugins: readonly string[]) => ({
    inputs: { on: 'm1', plugin: plugins.join(' ') },
    name: 'plugins.update',
    shown: { name: '', titles: TITLES },
});
const step = (plugin: string, does = `update ${plugin}`) => ({ does, plugin, writes: [] });
const failed = (subject: string, code = 'plugins.step-failed') => ({
    code,
    subject,
    when: 'a command failed',
});

describe('moved', () => {
    test('an update says what the engine moved and what it left, never what was asked', () => {
        // Given - three apps asked, one moved, one left with a reason, one left with none
        const answer = {
            notices: ['jq: left jq, the installed copy changed. An apply replaces it'],
            steps: [step('@spwn/git'), step('@spwn/node', 'refresh the lists of apt: read')],
        };
        const call = asked('@spwn/git', '@spwn/node', '@spwn/jq');

        // Then - each has its own words
        expect(movedOf(call, 'lab', answer)).toStrictEqual({
            kind: 'done',
            moved: ['@spwn/git'],
            said: 'Updated Git on lab. Node.js was left as before. jq was left: changed by hand.',
        });
        expect(movedOf(asked('@spwn/jq'), 'lab', { ...answer, steps: [] })).toStrictEqual({
            kind: 'refused',
            said: 'Nothing was updated on lab. jq was left: changed by hand.',
        });
        expect(movedOf(call, 'lab', {})).toBeUndefined();
    });

    test.each([
        [
            'plugins.step-failed',
            '@spwn/node: update node (exit 1); updated before it: @spwn/git; not tried: @spwn/jq',
            'Node.js could not be updated: its package manager stopped with an error (exit 1). Git was updated before it. jq was not started.',
        ],
        [
            'plugins.step-failed',
            '@spwn/node: update node (exit 1)',
            'Node.js could not be updated: its package manager stopped with an error (exit 1). Nothing else was updated.',
        ],
        [
            'plugins.step-failed',
            '@spwn/node: update node (exit 1): Error: no space left; try again.; not tried: @spwn/jq',
            'Node.js could not be updated: its package manager stopped with an error (exit 1): Error: no space left; try again. jq was not started.',
        ],
        [
            'plugins.no-such-package',
            '@spwn/node: node 24.0; not tried: @spwn/jq',
            'Node.js could not be updated: its package manager no longer has it as it was shown. jq was not started.',
        ],
    ])('%s says where the update stopped: %s', (code, subject, said) => {
        // Given - three apps asked, and where the engine stopped
        const call = asked('@spwn/git', '@spwn/node', '@spwn/jq');

        // Then - in a person's words, and any other failure keeps its own
        expect(stoppedOf(call, failed(subject, code))).toStrictEqual({ kind: 'refused', said });
        expect(stoppedOf(call, failed(subject, 'engine.busy'))).toBeUndefined();
    });
});
