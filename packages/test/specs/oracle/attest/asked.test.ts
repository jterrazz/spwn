import { packageData } from '../../../case/own.ts';
import type { Standing } from '../../../double/src/asked.ts';
import { attesting } from '../../../double/src/attesting.ts';
import type { Host } from '../../../double/src/attesting.ts';
import { settled } from '../../../double/src/settle.ts';

const file = 'programs/true/cases/answers.spec.yaml';
const signed = 'programs/git/cases/include.spec.yaml';

// value: a throwaway Linux guest with nothing missing, asked for one case.
const ready: Standing = {
    administrator: false,
    committed: true,
    has: () => true,
    left: [],
    listens: false,
    made: undefined,
    marker: 'tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01\n',
    request: `${file}\n`,
    system: 'ubuntu-24.04',
};

// value: a computer that writes down each thing it is asked, and whose programs all answer nothing.
function computer(): Host & { readonly asked: string[] } {
    const asked: string[] = [];
    return {
        asked,
        home: ({ files }) => {
            asked.push(`home of ${String(Object.keys(files).length)}`);
            return {
                ask: (program) => {
                    asked.push(program);
                    return { exit: 0, stderr: '', stdout: '' };
                },
                remove: () => {
                    asked.push('removed');
                },
            };
        },
        marks: () => {
            asked.push('marks');
            return {
                at: '2026-12-02T10:00:00Z',
                host: 'guest',
                image: 'tmp-bench3',
                release: 'Ubuntu 24.04.5 LTS',
                runner: '0'.repeat(40),
            };
        },
    };
}

function refused(change: Partial<Standing>): readonly string[] {
    const host = computer();
    const { missing, rows } = attesting(packageData(), { ...ready, ...change }, host);
    return [...missing, ...host.asked.map((one) => `asked ${one}`), rows].filter(Boolean);
}

describe('asked', () => {
    afterEach(settled);

    test('a guest with nothing missing runs each case in a home of its own and leaves its row', () => {
        // Given - two cases asked for, the second starting from files
        const host = computer();
        const request = `${file}\n${signed}\n`;
        const done = attesting(packageData(), { ...ready, request }, host);

        // Then - each had its home, taken away after it, and the first, which agrees, has the one row
        expect(done.missing).toStrictEqual([]);
        expect(host.asked.filter((one) => /^(?:home|removed)/u.test(one))).toStrictEqual([
            'home of 0',
            'removed',
            'home of 2',
            'removed',
        ]);
        expect(done.rows.match(/^- case: .*$/gmu)).toStrictEqual([`- case: ${file}`]);
        expect(done.findings.length).toBeGreaterThan(0);
    });

    test('a marker that is missing, not a throwaway guest’s or of another system is refused, and nothing is asked', () => {
        // Given - a guest that lacks nothing but its marker or its system

        // Then - each is named, and the computer was asked nothing
        expect([
            refused({ marker: undefined }),
            refused({ marker: 'my own computer\n' }),
            refused({ system: 'macos' }),
            refused({ system: undefined }).slice(0, 1),
        ]).toStrictEqual([
            [
                'marker: /var/tmp/spwn-proof-guest is not there: a real run is made on a throwaway guest alone',
            ],
            ['marker: /var/tmp/spwn-proof-guest does not name a throwaway guest'],
            ['marker: it names tmp-bench3, a guest of ubuntu-24.04, and this is macos'],
            ['system: this is neither macOS nor Ubuntu 24.04'],
        ]);
    });

    test('a request that is missing or names no case is refused, and so is what an earlier run left', () => {
        // Given - a guest that lacks nothing but a case to run, and one that ran before

        // Then - no case is never a success, and an old answer is never taken for a new one
        expect([
            refused({ request: undefined }),
            refused({ request: ' \n\n' }),
            refused({ left: ['rows.yaml'] }),
        ]).toStrictEqual([
            ['request: .artifacts/attest/ask.txt is not there, write a case a line in it'],
            ['request: it names no case'],
            ['output: rows.yaml is left from an earlier run, remove it'],
        ]);
    });

    test('a case that is unknown, asked twice, of another system, or without its program or service is refused', () => {
        // Given - one request for each
        const mac = 'programs/uname/cases/name-on-darwin.spec.yaml';
        const served = 'programs/ss/cases/listening.spec.yaml';

        // Then - each case is named with what it lacks
        expect([
            refused({ request: 'programs/true/cases/none.spec.yaml' }),
            refused({ request: `${file}\n${file}` }),
            refused({ request: mac }),
            refused({ has: () => false }),
            refused({ request: served }),
        ]).toStrictEqual([
            ['case: programs/true/cases/none.spec.yaml is no case of the emulator'],
            [`case: ${file} is asked twice`],
            [`case: ${mac} is no case of ubuntu-24.04`],
            [`case: ${file} needs the program true, which is not installed`],
            [`case: ${served} starts from a service or a state this runner does not supply`],
        ]);
    });

    test('a container the run made for itself needs no marker, and may start the listeners of a case alone', () => {
        // Given - a container, a case that starts from a listener, and one that starts from a state
        const made = { listens: true, made: 'ubuntu:24.04', marker: undefined };
        const listening = 'programs/ss/cases/listening.spec.yaml';
        const given = 'programs/df/emulated/root-seeded-on-darwin.spec.yaml';

        // Then - the first runs, and the state is still refused
        expect([
            refused({ ...made, request: listening }).some((one) => one.startsWith('case:')),
            refused({ ...made, request: given, system: 'macos' }),
        ]).toStrictEqual([
            false,
            [`case: ${given} starts from a service or a state this runner does not supply`],
        ]);
    });

    test('an administrator, a case that needs one, and a runner no commit holds are refused', () => {
        // Given - a case run behind sudo
        const root = 'programs/sudo/cases/apt-get-install-of-a-held-package.spec.yaml';

        // Then - none reaches a program
        expect([
            refused({ administrator: true }),
            refused({ request: root }),
            refused({ committed: false }),
        ]).toStrictEqual([
            ['caller: a real run is never made as the administrator'],
            [`case: ${root} needs the administrator, whom a real run never asks for`],
            ['runner: no commit holds packages/test as it is here'],
        ]);
    });

    test('everything missing is named at once', () => {
        // Given - an unknown system, no marker, the administrator and no request
        const all = refused({
            administrator: true,
            marker: undefined,
            request: undefined,
            system: undefined,
        });

        // Then - one refusal says the four things to repair
        expect(all).toHaveLength(4);
    });
});
