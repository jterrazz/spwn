import type { Picture, Shell } from '../../../src/application/gateway/shell.ts';
import {
    everyOf,
    isObject,
    listOf,
} from '../../../src/infrastructure/outbound/engine/fleet/asked.ts';
import type { Transport } from '../../../src/infrastructure/outbound/engine/watched.ts';
import { folderedBy } from './foldered.ts';
import { ASKED, BARE, engineOf, FILE, line, PLUGINS } from './machinefile.ts';
import type { Asked } from './machinefile.ts';

const LIBRARY = {
    kinds: [
        {
            files: [{ name: FILE, summary: BARE.summary, system: 'linux', title: 'Web app' }],
            kind: 'machinefile',
        },
    ],
    path: '/Users/you/.local/share/spwn/library',
    source: 'yours',
};

// value: nothing was kept at the last opening, so the acts of the page reach the engine below.
const picture: Picture = {
    build: 'now',
    closing: () => () => undefined,
    keep: () => undefined,
    kept: () => undefined,
};

// value: what the engine of the fixture answers, told for the machines that follow the file.
const following = (answer: unknown): unknown =>
    JSON.parse(
        JSON.stringify(answer).replaceAll(
            /"machinefile":"(?:@spwn\/developer|@spwn\/bookkeeper|machines\/ios-build\.yaml)"/gu,
            `"machinefile":"${FILE}"`,
        ),
    );

// value: a source of the Library with the plugins of the page by the titles the engine gives them.
const titled = (source: unknown): unknown => ({
    ...(isObject(source) ? source : {}),
    kinds: everyOf(listOf(source, 'kinds'), (kind) => ({
        ...(isObject(kind) ? kind : {}),
        files: everyOf(listOf(kind, 'files'), (file) => {
            const title = isObject(file) ? PLUGINS[String(file.name)] : undefined;
            return { ...(isObject(file) ? file : {}), ...(title === undefined ? {} : { title }) };
        }),
    })),
});

// value: what the fixture answers, told for the file of the page.
const TOLD: Readonly<Record<string, (answer: unknown, asked: Asked) => unknown>> = {
    'checks.list': following,
    'engine.status': () => ({ open: true, pid: 7, since: '2026-12-01T10:00:00Z' }),
    'library.list': (answer) => {
        const sources = everyOf(listOf(answer, 'sources'), titled) ?? [];
        return { sources: [LIBRARY, ...sources] };
    },
    'machines.show': (answer, asked) =>
        asked === 'giving' && isObject(answer)
            ? { ...answer, protected: true, scope: 'machines:manage' }
            : answer,
};

const wrapOf =
    (asked: Asked) =>
    (transport: Transport): Transport => {
        const engine = engineOf(asked);
        return (call, input, heard, word) => {
            const own = engine(call, input, word?.planned === true);
            if (own !== undefined) {
                heard(own);
                return () => undefined;
            }
            const told = TOLD[call];
            return transport(
                call,
                input,
                (one) => {
                    const said: unknown =
                        one.kind === 'line' && told !== undefined
                            ? JSON.parse(one.line)
                            : undefined;
                    heard(
                        told !== undefined && isObject(said)
                            ? line({ ...said, answer: told(said.answer, asked) })
                            : one,
                    );
                },
                word,
            );
        };
    };

// value: the app of a process that opens a file in the editor of its person, and none of the rest this page asks.
const shell: Shell = {
    allow: () => undefined,
    app: 'Spwn',
    drawn: () => undefined,
    editFile: async (file) => {
        document.documentElement.dataset.edited = file;
        return { state: 'done' };
    },
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

// value: what an address that names a Machinefile has the window drawn on: the engine that holds it, and an app with an
// value: editor.
function composedBy(asked: null | string) {
    if (asked === null) {
        return { app: {}, engine: {} };
    }
    const known = ASKED.find((one) => one === asked);
    if (known === undefined) {
        throw new TypeError(`no Machinefile is staged as ${asked}`);
    }
    return { app: { shell }, engine: { picture, wrap: wrapOf(known) } };
}

/** What the folders and the Machinefile an address names have the window drawn on. */
export function stagedBy(asked: Pick<URLSearchParams, 'get'>) {
    const [foldered, composed] = [
        folderedBy(asked.get('folders'), asked.get('saving')),
        composedBy(asked.get('composed')),
    ];
    return {
        app: { ...foldered.app, ...composed.app },
        engine: { ...foldered.engine, ...composed.engine },
    };
}
