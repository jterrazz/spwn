import { filesOf } from '../../__setup__/files.ts';
import { answersNotOpen, notOpenSentence, standsFor } from '../../__setup__/told.ts';
import { countsOf, held, measure } from '../__setup__/ceilings.ts';
import { messages, tree, without, written } from './__setup__/tree.ts';

const sentence = notOpenSentence(messages);
const notOpen = 'Spwn is not open. Open it: spwn-next open\n';
const share = {
    list: 'packages/extensions/machines/ports/specs/stories/pending.txt',
    options: ['--to', '--confirm'],
    words: 'ports share',
};

describe('told', () => {
    test('a run that answers only "Spwn is not open" tells no command and no option, so its lines still count', () => {
        // Given - a tree whose not-open stories type `reset --confirm reset` and `ports share --to --confirm`, and the file at its counts
        const measured = measure(filesOf(tree()));

        // Then - each count is where it is written, the lines a not-open run alone stands for counted and named, a fixture's not read
        expect(held(countsOf(written).counts, measured)).toStrictEqual([]);
        expect(measured.flatMap((one) => one.beyond ?? [])).toStrictEqual([
            'command reset',
            'option reset --confirm',
            'command ports share',
            'option ports share --confirm',
            'option ports share --to',
        ]);
    });

    test('a not-open answer is its sentence, whatever status the run says or leaves unsaid', () => {
        // Given - the not-open answer, the same words under another status and under none, and another sentence under exit 3
        const runs = [
            { command: 'reset', exit: 3, output: notOpen },
            { command: 'reset', exit: 1, output: notOpen },
            { command: 'reset', exit: 3, output: 'memory.closed: the memory is closed\n' },
            { command: 'reset', output: notOpen },
        ];

        // Then - every run that prints the sentence answers not-open, and the other sentence does not
        expect(runs.map((run) => answersNotOpen(run, sentence))).toStrictEqual([
            true,
            true,
            false,
            true,
        ]);
    });

    test('a line another run tells, or the list holds, is not stood for by a not-open run', () => {
        // Given - a not-open share, a share that answers with a table, and a list that holds one option
        const runs = [
            { command: 'ports share 80 --to public --confirm public', exit: 3, output: notOpen },
            { command: 'ports share 80 --to public', exit: 0, output: '80 public\n' },
            { command: 'ports share 81', exit: 3, output: 'ports.taken: the port is taken\n' },
        ];
        const pending = ['option ports share --confirm'];

        // Then - nothing is left: the command and `--to` are told, `--confirm` is pending
        expect(standsFor(share.list, { commands: [share], pending, runs, sentence })).toStrictEqual(
            [],
        );
        expect(
            standsFor(share.list, {
                commands: [share],
                pending: [],
                runs: runs.slice(0, 1),
                sentence,
            }),
        ).toStrictEqual([
            'command ports share',
            'option ports share --confirm',
            'option ports share --to',
        ]);
    });

    test('a stories list counted with no reference page or no messages is refused, never read as standing for nothing', () => {
        // Given - the tree without its reference page of commands, then without the command line's messages
        const pageless = filesOf(without('docs/reference/commands.md'));
        const messageless = filesOf(without('apps/cli/messages.yaml'));

        // Then - each is refused, naming the file that is missing
        expect(() => measure(pageless)).toThrow('docs/reference/commands.md is not in the tree');
        expect(() => measure(messageless)).toThrow('apps/cli/messages.yaml is not in the tree');
    });

    test('the messages of the command line with no sentence for not-open are refused', () => {
        // Given - messages that hold no `not-open`
        const other = "messages:\n    - { id: opening, exit: 0, says: 'Spwn is opening' }\n";

        // Then - the reader refuses rather than read every run as telling
        expect(() => notOpenSentence(other)).toThrow(
            'the messages of the command line hold no sentence for `not-open`',
        );
    });
});
