import { realKernel } from '@spwn/core/engine/system';
import { declared } from '@spwn/engine/declared';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

import { owed, provedHere, stale } from './__setup__/proved.ts';
import type { Tree } from './__setup__/proved.ts';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));

// value: a tree of two acts, one of which a story shows done, and the other refused.
function small(more: Readonly<Record<string, string>> = {}): Tree {
    const files: Readonly<Record<string, string>> = {
        'app/cli/specs/stories/elsewhere.txt': '',
        'docs/reference/commands.md': [
            '| `spwn ports share` | `ports.share` | No | `<port>` | |',
            '| `spwn ports unshare`, `spwn ports back` | `ports.unshare` | No | `<port>` | `--plan` |',
            '| `spwn ports list` | `ports.list` | No | | |',
        ].join('\n'),
        'spec.ts': 'asks ports.unshare',
        'specs/port/stories-passing.txt': 'share.spec.yaml\n',
        'share.spec.yaml': [
            'runs:',
            '    - { command: ports share 80, exit: 0 }',
            '    - { command: ports unshare 80 --plan, exit: 0 }',
            '    - { command: ports unshare 80, exit: 2 }',
        ].join('\n'),
        'unlisted.spec.yaml': 'runs: [{ command: ports unshare 80, exit: 0 }]',
        ...more,
    };
    return { acts: new Set(['ports.share', 'ports.unshare']), read: (path) => files[path] };
}

const line = 'ports unshare | spec.ts | the spec of its brick takes the port back';
const saying = (text: string) => small({ 'app/cli/specs/stories/elsewhere.txt': text });

describe('proved', () => {
    test('each act the reference lists is done by a story that runs, or says where it is proved instead', () => {
        // Given - the calls the program declares, and the files of this repository
        const kernel = realKernel(() => {
            throw new Error('the proof ends no process');
        });
        const metas = declared(kernel).map((one) => one.meta());
        const acts = metas.filter((one) => one.acts || one.plans || one.confirms);
        const tree: Tree = {
            acts: new Set(acts.map((one) => one.name)),
            read: (path) =>
                existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined,
        };

        // Then - no act is owed a proof, and no line of the other places is stale
        expect(provedHere(tree).length).toBeGreaterThan(15);
        expect([owed(tree), stale(tree)]).toStrictEqual([[], []]);
    });

    test('a plan, a refusal and a story that never runs do not prove an act', () => {
        // Given - an act only planned and refused, and done by a story no list runs
        const tree = small();

        // Then - it is owed, by its first words
        expect([provedHere(tree), owed(tree)]).toStrictEqual([['ports share'], ['ports unshare']]);
    });

    test('a line names an act no story does, a file that asks its call and a reason', () => {
        // Given - a whole line, then one with each part wrong
        const wrong = [
            'ports share | spec.ts | a story does it',
            'ports list | spec.ts | it is no act',
            'ports unshare | gone.ts | its file is gone',
            'ports unshare | docs/other.md | its file says nothing of it',
            'ports unshare | spec.ts |',
        ];
        const other = { 'docs/other.md': 'nothing' };

        // Then - the first settles the act, and each other is stale
        expect([owed(saying(line)), stale(saying(line))]).toStrictEqual([[], []]);
        expect(
            wrong.map(
                (one) =>
                    stale(small({ ...other, 'app/cli/specs/stories/elsewhere.txt': one })).length,
            ),
        ).toStrictEqual([1, 1, 1, 1, 1]);
    });
});
