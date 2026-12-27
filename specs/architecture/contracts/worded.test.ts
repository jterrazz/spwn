import { fileURLToPath } from 'node:url';

import { plannedOf } from '../../../apps/desktop/src/infrastructure/outbound/engine/fleet/choices.ts';
import { inWords } from '../../../apps/desktop/src/infrastructure/outbound/engine/refused.ts';
import { why as readWhy } from '../../../apps/desktop/src/infrastructure/outbound/engine/unread.ts';
import {
    plainWords,
    worded,
} from '../../../apps/desktop/src/infrastructure/outbound/engine/worded.ts';
import { filesOnDisk } from '../../__setup__/files.ts';
import { modesOf } from '../__setup__/rules/failures.ts';
import { productFiles } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

// value: words with their marks taken off, as the window draws them, in lower case at their start.
const bare = (said: string): string =>
    said.replaceAll('`', '').replace(/^./u, (one) => one.toLowerCase());

// value: what a word taken out leaves behind.
const HOLE = / {2}|\( |[([{]$/u;

// value: the commands a sentence spells, each with its marks.
const commands = (words: string): readonly string[] =>
    [...words.matchAll(/`[a-z][\w./-]* [^`]+`/gu)].map(([one]) => one);

const isPaired = (said: string): boolean =>
    said.split('`').length % 2 === 1 && said.split('(').length === said.split(')').length;

describe('worded', () => {
    test('every refusal the tree declares is said whole in the window, its first step after it', () => {
        // Given - each refusal, as its declaration writes it
        const tree = load(filesOnDisk(root));
        const declared = productFiles(tree)
            .flatMap((file) => modesOf(tree, file))
            .filter(({ code, when }) => code !== '' && when !== '');

        // When - the window says it
        const read = declared.map(({ code, repair, when }) => ({
            code,
            repair: bare(repair),
            said: worded({ code, repair, when }),
            when: `${bare(when)}.`,
        }));

        // Then - its sentence is whole, then its first step up to an end of its own, and nothing is missing in between
        const broken = read.filter(({ repair, said, when }) => {
            const [why, next] = [
                bare(said).slice(0, when.length),
                bare(said).slice(when.length + 1),
            ];
            const step = bare(next).replace(/[!.?]$/u, '');
            const after = repair.slice(step.length);
            const isWhole = repair.startsWith(step) && /^(?:$|; |[!.?](?:$| ))/u.test(after);
            return why !== when || !isWhole || !isPaired(said) || HOLE.test(said);
        });
        expect(broken).toStrictEqual([]);
        expect(declared.length).toBeGreaterThan(400);
    }, 20_000);

    test('every command a refusal spells is left as it is typed, and its reason is said, wherever the window tells it', () => {
        // Given - each refusal of the tree, met for a reason of its own
        const reason = '@spwn/fzf is not in the Library, near names: fd';
        const tree = load(filesOnDisk(root));
        const declared = productFiles(tree)
            .flatMap((file) => modesOf(tree, file))
            .filter(({ code, when }) => code !== '' && when !== '');

        // When - the window says it as an operation, a read and a preview
        const said = declared.map(({ code, repair, when }) => {
            const told = {
                failure: { code, repair, subject: reason, when },
                kind: 'failure',
            } as const;
            let preview = '';
            try {
                plannedOf(told, 'dev');
            } catch (error) {
                preview = String(error);
            }
            return { code, preview, read: readWhy(told, 'a plan'), repair, when };
        });

        // Then - no command loses a word, and none of them drops the reason
        const broken = said.filter(
            ({ preview, read, repair, when }) =>
                commands(`${when}. ${repair}`).some(
                    (one) => !inWords(`${when}. ${repair}`).includes(one),
                ) ||
                commands(preview).some(
                    (one) => !`${when}. ${repair}`.replaceAll('<machine>', 'dev').includes(one),
                ) ||
                !preview.includes(reason) ||
                !read.includes(reason),
        );
        expect(broken.map(({ code }) => code)).toStrictEqual([]);
    }, 20_000);

    test('every code the tree declares is told from a host, wherever a cause spells it', () => {
        // Given - each code, before the words of its cause and inside another
        const tree = load(filesOnDisk(root));
        const codes = productFiles(tree)
            .flatMap((file) => modesOf(tree, file))
            .flatMap(({ code }) => (code === '' ? [] : [code]));

        // Then - none is left on screen, and what it is about is
        const left = codes.filter(
            (code) =>
                plainWords(`dev: ${code}: github.com did not answer`) !==
                'dev: github.com did not answer',
        );
        expect(left).toStrictEqual([]);
    }, 20_000);
});
