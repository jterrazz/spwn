import { imageFiles, libraryName, listDownloading, login, reaches } from '@spwn/core';
import { atTheTerminal, home, terminalPath } from '@spwn/core/engine/engine';
import { completionOf } from '@spwn/core/engine/engine/contract/completion';
import { openOf } from '@spwn/core/engine/engine/contract/open';
import { editOf } from '@spwn/core/engine/engine/contract/preferences';
import { useOf } from '@spwn/core/engine/engine/contract/use';
import { createSystem, realKernel, terminal } from '@spwn/core/engine/system';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler, Meta } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import {
    here as channelled,
    program as named,
    state,
    version,
} from '@spwn/core/kernel/configuration/place';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { build } from '@spwn/core/kernel/program/channels';
import { alone, lastRefusal, unheld } from '@spwn/engine/alone';
import { declared as composed } from '@spwn/engine/declared';
import { extensions } from '@spwn/engine/extensions';
import { lined } from '@spwn/engine/lined';

import { goingOn } from './application/command/going.ts';
import { placing } from './application/command/placed.ts';
import { Run } from './application/command/run.ts';
import { closed } from './application/gateway/engine.ts';
import { Json } from './infrastructure/outbound/data/json.ts';
import { opening } from './infrastructure/outbound/desktop/desktop.ts';
import { editorsOf } from './infrastructure/outbound/desktop/editors.ts';
import { Alone } from './infrastructure/outbound/engine/alone.ts';
import { askedHere } from './infrastructure/outbound/engine/composed.ts';
import { carrying, loginThrough } from './infrastructure/outbound/engine/through.ts';
import { attended } from './infrastructure/outbound/terminal/attended.ts';
import { awaiting } from './infrastructure/outbound/terminal/awaiting.ts';
import {
    bare,
    commands,
    hiddenOf,
    typable,
    typed,
} from './infrastructure/outbound/terminal/commands.ts';
import { Completion } from './infrastructure/outbound/terminal/completion.ts';
import { Header, hour, screened } from './infrastructure/outbound/terminal/header.ts';
import { listed } from './infrastructure/outbound/terminal/listed.ts';
import { messages } from './infrastructure/outbound/terminal/messages.ts';
import { handed, seated, Terminal } from './infrastructure/outbound/terminal/seat.ts';
import { bound, everySecond, output } from './infrastructure/outbound/terminal/streams.ts';
import { Drawn, person, pipe } from './infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from './infrastructure/outbound/terminal/terminal.ts';
import { versioned } from './infrastructure/outbound/terminal/version.ts';
import { choicesOf, doorOn } from './infrastructure/outbound/uses/composed.ts';
import { present } from './presentation/presenter/presenters.ts';

// value: the exit of a command whose reader closed its output, as a shell counts a program ended by a closed pipe, so
// an act nobody saw end is never said to have succeeded.
const unheard = 141;

const out = output(process.stdout, () => process.exit(unheard));
// invariant: a reader that leaves the notices alone takes no answer from anyone: the command goes on to its own exit.
const err = output(process.stderr, () => undefined);

const screen = screened((bytes) => kernel.self.shown(bytes));

// value: what answers a call declared here but asked of no one: Spwn is not open.
const refusing = async (): Promise<never> => await Promise.reject(closed);

// value: the declarations of the calls the command line binds alone: none answers through here, since the router
// answers each before any engine is asked; they are declared so the words, the flags and Tab read them as any call.
const bindings: readonly Handler[] = [
    bind(completionOf, refusing),
    bind(openOf, refusing),
    bind(useOf, refusing),
    bind(editOf, refusing),
];

// invariant: the composition root of the shipped command line. Every call the program declares but the `untyped` ones,
// read from the program's declarations-only composition and never from a second list, is asked of the engine through
// its socket, placed by the home alone, dialled only once the real kernel, reading with no link followed, finds it a
// socket of the user this process runs as in a folder of his closed to others; none is answered here but the doctor,
// the log and the uninstall while no engine answers (`aloneOf`); the command line's own lists are the files of the
// face, its bare nouns the ones the program's extensions declare. The reach of `machines ssh|exec` is composed with the
// system's own ssh and the seat of this terminal: a person is there when its three streams are terminals, read once
// here; `ssh` needs one, `exec` runs a command and needs none. A program run at the terminal is handed the home, the
// terminal's kind and the language alone, the variables K-01 lets its adapter read (`handed`). The machine a terminal
// chose is kept in the folder of this channel's state by its session, and said on the stream of errors before a command
// that runs there. What each stream says is drawn for a person when that stream is a terminal, and for a pipe
// otherwise. `open` and `preferences edit` run the programs the owner's preferences name, never one the folder it runs
// in names, handed that environment alone. The terminal's PATH, read by K-01's adapter, is sent to the doctor alone,
// routed by every call the program declares; a terminal that sets none sends none, and the doctor judges none.
const kernel = realKernel((code) => process.exit(code));
const place = state((name) => (name === 'HOME' ? home() : undefined));

// value: what a maker makes, made the first time it is asked and handed again after.
function once<Made>(make: () => Made): () => Made {
    let made: Made | undefined;
    return () => (made ??= make());
}

// value: the program's declarations, its two programs, its lists and the reaches, composed once, and only when the
// program is asked anything but `--version`.
const composedOnce = once(() => {
    const lists = listed();
    const declared = typable(composed(kernel), lists.commands);
    const [excepted, closedCommands, typedAlone] = commands(lists.commands, bare(extensions));
    const hidden = hiddenOf(lists.commands);
    return {
        closedCommands,
        declared,
        engineProgram: new Program({
            alone: typedAlone,
            calls: declared,
            excepted,
            hidden,
            name: named,
        }),
        excepted,
        lists,
        program: new Program({
            alone: typedAlone,
            calls: [...declared, ...bindings],
            excepted,
            hidden,
            name: named,
        }),
        reached: reaches(),
        said: messages(lists.messages, channelled),
    };
});

// value: the calls answered alone, composed over the real system, beside every other call the program declares.
async function answeringAlone(): Promise<Alone> {
    const { declared, excepted } = composedOnce();
    const calls = await alone({
        cwd: process.cwd(),
        executable: kernel.self.executable,
        home: home() ?? '',
        kernel,
        mac: process.platform === 'darwin',
    });
    const own = new Set(calls.map((call) => call.meta().name));
    return new Alone({
        calls: [...declared.filter((call) => !own.has(call.meta().name)), ...calls],
        excepted,
        name: named,
        recall: async () => await Promise.reject(closed),
        recalled: [],
        unheld,
    });
}

// invariant: with the engine not there, a command declared `closed` whose words reach the doctor, the log or the
// uninstall is answered by those calls composed here, over the real system, once and only when one is asked; the
// words are routed by every call the program declares first, so any other command stays closed and composes nothing.
const aloneOf = once(answeringAlone);
const beside = {
    ask: async (...[context, sent, each]: Parameters<Alone['ask']>) => {
        const [call, found] = composedOnce().program.named(sent);
        if (!found || !unheld.includes(call)) {
            await Promise.reject(closed);
        }
        const answering = await aloneOf();
        await answering.ask(context, sent, each);
    },
};
const data = new Json(out);
const atTerminal = handed(home(), atTheTerminal());
const searched = terminalPath();
const here = process.cwd();
const system = createSystem(kernel);
const opener = opening({
    env: atTerminal,
    mac: process.platform === 'darwin',
    own: { home: home() ?? '', kernel, uid: kernel.self.uid },
    runner: system.programs,
});

// value: what is said on each stream, drawn for who reads it, the commands a document leads to named by this program.
function drawnWith(said: ReturnType<typeof messages>, answers: Reader, refusals: Reader): Drawn {
    return new Drawn({
        answers,
        data,
        err,
        out,
        present: (call, document) => present(call, document, named),
        refusals,
        said,
    });
}

function announceImport(): void {
    err.write('Reading package managers and matching installed packages against the Library…\n');
}

// value: the line a person waits by, written over the last one, and wiped when it is empty.
function waitingLine(line: string): void {
    err.write(`\r\u001B[2K${line}`);
}

// value: what the command line says when the engine is not there, why its last start was refused, when a command cannot
// run as it was typed, or when an act goes on once its person left. In a guest, its Mac is what does not
// answer.
function sentencesOf(said: ReturnType<typeof composedOnce>['said'], guest: boolean) {
    return {
        ending: (call: Meta) => {
            const ending = said['still-ending'];
            return lined(call) ? ending : ending && { ...ending, repair: '' };
        },
        goesOn: (call: Meta) => said[goingOn(call, lined(call))],
        needsTerminal: said['needs-terminal'],
        notOpen: said[guest ? 'mac-silent' : 'not-open'],
        notOpened: said['not-opened'],
        opening: said.opening,
        refusedLast: async (context: Parameters<typeof lastRefusal>[0]) => {
            const last = await lastRefusal(context, { home: home() ?? '', system });
            const leads = said['refused-last']?.says ?? '';
            return last === undefined ? undefined : { ...last, leads };
        },
        tooLate: said['too-late'],
    };
}

const recipes = { imageFiles, libraryName };

// value: the command line's run, over the program composed and the seat of this terminal, read once.
async function runOf() {
    const { closedCommands, engineProgram, lists, program, reached, said } = composedOnce();
    const streams = await Promise.all([0, 1, 2].map(async (fd) => await kernel.isatty(fd)));
    const sitting = seated(streams);
    const [answers = pipe, reader = pipe] = streams
        .slice(1)
        .map((told) => ('value' in told && told.value ? person : pipe));
    const at = { home: home() ?? '', state: place, system };
    const own = { ...at, files: doorOn(at), kernel, uid: kernel.self.uid };
    const ruled = { bound, kernel, listing: bindings, place, program: engineProgram };
    const { guest, ports } = await askedHere(ruled, { alone: beside, desktop: opener });
    const run = new Run({
        ...choicesOf(own),
        ...attended({
            ...own,
            editor: editorsOf({ ...own, path: searched ?? '' }),
            folder: here,
            program,
        }),
        ...ports,
        awaiting: async (asked) => await awaiting(program, asked),
        closed: closedCommands,
        data,
        drawn: drawnWith(said, answers, reader),
        header: new Header({ err, hour, reader, said, screen }),
        now: () => new Date(kernel.clock.now()),
        name: named,
        named: (asked) => program.named(asked),
        ...(sitting ? { importing: announceImport } : {}),
        told: ['accounts.sign-in', 'images.build', 'images.update', 'machines.cp'],
        waiting: { ticking: everySecond, on: listDownloading, says: waitingLine },
        ...sentencesOf(said, guest),
        on: (words) => program.on(words),
        placed: (words) => program.placed(words, placing(here, home(), recipes)),
        ...(searched === undefined ? {} : { path: searched }),
        reaches: reached,
        seat: new Terminal({
            door: terminal(kernel),
            env: atTerminal,
            err,
            here: sitting,
            keys: system.typing,
        }),
        shells: new Completion({
            commands: typed(program),
            program: named,
            scripts: lists.scripts,
        }),
        login: guest ? loginThrough(place, kernel.self.executable) : login,
    });
    return { run: guest ? carrying(run, { ...process, err, place }) : run, sitting };
}

// invariant: `--version` is answered before any engine is asked and before anything is composed (Go `main.go:36`), so
// it costs no declaration.
const words = Bun.argv.slice(2);
if (!versioned(words, { build, version }, out, data)) {
    const { run, sitting } = await runOf();
    const [context, cancel] = withCancel(background());
    const [gone, leave] = withCancel(background());
    const interrupt = (): void => {
        if (context.signal.aborted) {
            leave();
        }
        cancel();
    };
    process.on('SIGINT', interrupt);
    process.exitCode = await run.do(context, words, gone);
    process.removeListener('SIGINT', interrupt);
    // invariant: the input a question took is held open once its line is read, or for ever when it was interrupted, and
    // never keeps the process: at a terminal, whose writes are done as they are asked, it is ended here.
    if (context.signal.aborted || sitting) {
        process.exit();
    }
}
