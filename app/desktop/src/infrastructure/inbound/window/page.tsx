import type { ReactElement } from 'react';

import {
    Blank,
    Briefs,
    Button,
    Loading,
    Notice,
    Table,
    Tiles,
} from '../../../../../../ui/components/package/src/index.ts';
import type { NavigationEntry } from '../../../application/gateway/engine.ts';
import { AROUND } from '../../../application/navigation/state.ts';
import type { Action, Block, PageDocument, Tile } from '../../../application/page/document.ts';
import type { Shown } from '../../../application/page/state.ts';
import { Pressed, rowed } from './cells.tsx';
import type { Hands } from './cells.tsx';
import { barred, coloured, ended, figured, united } from './formed.ts';
import { Icon } from './icons.tsx';

function answered(
    action: Action | undefined,
    hands: Hands,
    small: boolean,
): ReactElement | undefined {
    return action === undefined ? undefined : (
        <Pressed action={action} hands={hands} small={small} />
    );
}

// invariant: a tile is formed here from what it reads: a number becomes its figure and what is said beside it; what
// invariant: the engine said in its own words is passed as it was said. Its series becomes bars in its measure's
// invariant: colour.
function tiled(tile: Tile): Parameters<typeof Tiles>[0]['tiles'][number] {
    const said =
        tile.reads.kind === 'amount'
            ? { figure: figured(tile.reads.amount), unit: united(tile.reads.amount) }
            : { figure: tile.reads.figure, unit: tile.reads.words };
    return {
        ...said,
        line: tile.line,
        series: tile.series === undefined ? undefined : barred(tile.series),
        title: tile.title,
        ...(tile.series === undefined ? {} : { colour: coloured(tile.series.measure) }),
    };
}

type Drawing = { readonly hands: Hands; readonly read: string | undefined };

// invariant: every kind of block has its component, and the list is closed: a kind added to a document and not
// invariant: drawn here does not compile.
function Drawn({
    block,
    drawing,
}: {
    readonly block: Block;
    readonly drawing: Drawing;
}): ReactElement {
    switch (block.kind) {
        case 'briefs': {
            return <Briefs briefs={block.briefs} none={block.none} />;
        }
        case 'notice': {
            return (
                <Notice
                    action={answered(block.action, drawing.hands, true)}
                    detail={block.detail}
                    title={block.title}
                    tone={block.tone}
                />
            );
        }
        case 'table': {
            return (
                <Table
                    columns={block.columns.map((label, at) => ({
                        end: ended(block.rows[0]?.[at]),
                        label,
                    }))}
                    none={block.none}
                    rows={block.rows.map((cells, at) => rowed(cells, at, drawing))}
                    title={block.title}
                />
            );
        }
        case 'tiles': {
            return <Tiles tiles={block.tiles.map((tile) => tiled(tile))} />;
        }
    }
}

function Blocks({
    document,
    drawing,
}: {
    readonly document: PageDocument;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <>
            {document.blocks.map((block, at) => (
                <Drawn
                    block={block}
                    drawing={drawing}
                    key={`${at}:${block.kind}:${'title' in block ? block.title : ''}`}
                />
            ))}
        </>
    );
}

// value: the language every sentence of the window is written in, so a date inside one is written in it too,
// value: whatever the language of the Mac: day, month, year, and a clock of 24 hours.
const LANGUAGE = 'en-GB';

// invariant: an instant is formed here, by the window, for who reads it: the day and the minute in the zone of this
// invariant: Mac, the zone named beside them, in the one language of the window. `zone` is this Mac's own when not
// invariant: given. An instant the engine wrote in no form a clock reads is said as it was written, and one it did
// invariant: not give is said not given.
export function dated(at: string | undefined, zone?: string): string {
    if (at === undefined) {
        return 'at a time the engine did not give';
    }
    const instant = new Date(at);
    if (Number.isNaN(instant.getTime())) {
        return `at ${at}`;
    }
    const clock = new Intl.DateTimeFormat(LANGUAGE, {
        day: 'numeric',
        hour: '2-digit',
        hourCycle: 'h23',
        minute: '2-digit',
        month: 'short',
        timeZone: zone,
        timeZoneName: 'short',
        year: 'numeric',
    });
    return `on ${clock.format(instant)}`;
}

// invariant: a refusal is said for what it is: the engine's own words when it gave some, the mark it left when that
// invariant: is all it sent, and never a cause the engine did not say.
function refused(why: string | undefined, marked: string | undefined): string {
    if (why !== undefined) {
        return `The engine said: ${why}`;
    }
    return marked === undefined
        ? 'The engine refused it, and said no more.'
        : `The engine marked it ${marked}, and sent no cause.`;
}

function sentence(document: PageDocument | undefined, otherwise: string): string {
    return document === undefined || document.says === '' ? otherwise : document.says;
}

/**
 * What the head of a page says under its name: the document's own sentence once read, its state until then. A
 * document kept says first when it was read and that it was not read since, so its sentence is read as of then. A
 * page that holds nothing, and one the engine did not answer, keep the sentence of the document they have.
 */
export function saying(root: string, shown: Shown): string {
    switch (shown.state) {
        case 'drawn': {
            return sentence(shown.document, root);
        }
        case 'empty': {
            return sentence(shown.document, `${root} · nothing yet`);
        }
        case 'kept': {
            const then = `Read ${dated(shown.at)}, and not since`;
            return shown.document.says === '' ? `${then}.` : `${then}: ${shown.document.says}`;
        }
        case 'loading': {
            return `${root} · reading`;
        }
        case 'lost':
        case 'unread': {
            return `${root} · not read`;
        }
        case 'unanswered': {
            return sentence(shown.document, `${root} · not read`);
        }
        case 'unbuilt': {
            return `${root} · not built yet`;
        }
    }
}

// value: the two buttons the window offers of its own: the way to what explains an empty page, and the call that
// value: starts the program again when its engine does not answer.
const EXPLAINED: Action = {
    kind: 'open',
    label: 'Read how it fills',
    page: AROUND.guide,
    weight: 'plain',
};
const RESTARTED: Action = {
    call: 'restart',
    confirms: false,
    kind: 'call',
    label: 'Start the engine',
    weight: 'primary',
};

// invariant: a page the engine did not answer says so above, with the way to read it again, then that there is
// invariant: nothing to show and what would change that. What was seen last is said kept only when something was.
function Unanswered({
    hands,
    shown,
}: {
    readonly hands: Hands;
    readonly shown: Extract<Shown, { readonly state: 'unanswered' }>;
}): ReactElement {
    const kept = shown.document === undefined ? '' : ' What you saw last is kept.';
    return (
        <>
            <Notice
                action={<Button label="Try again" press={hands.again} small weight="plain" />}
                detail={`This page could not be read: no answer in ${String(shown.after)} s.${kept}`}
                title="The engine did not answer"
                tone="bad"
            />
            <Blank
                action={<Pressed action={RESTARTED} hands={hands} small={false} />}
                detail="The engine runs on this Mac. Start it, then try again."
                mark={<Icon name="bad" />}
                title="Nothing to show"
            />
        </>
    );
}

/**
 * The body of a page the engine gives a document for, in the state it is shown in: its blocks, or one true sentence
 * in their place when the engine refused it, when it holds nothing, when the engine did not answer and when no
 * engine answers; and, while it is read, the shapes of the whole page, its head with them.
 */
export function Read({
    entry,
    hands,
    shown,
}: {
    readonly entry: NavigationEntry;
    readonly hands: Hands;
    readonly shown: Exclude<Shown, { readonly state: 'unbuilt' }>;
}): ReactElement {
    const mark = <Icon name={entry.mark} />;
    switch (shown.state) {
        case 'drawn':
        case 'kept': {
            return <Blocks document={shown.document} drawing={{ hands, read: shown.at }} />;
        }
        case 'empty': {
            return (
                <Blank
                    action={<Pressed action={EXPLAINED} hands={hands} small={false} />}
                    detail={shown.document.none ?? 'The engine read it, and lists nothing.'}
                    mark={mark}
                    title={`Nothing in ${entry.label} yet`}
                />
            );
        }
        case 'loading': {
            return <Loading label={`Reading ${entry.label}`} />;
        }
        case 'lost': {
            return (
                <Blank
                    detail={`${entry.label} is read from the engine. It is drawn as soon as the engine can be read.`}
                    mark={mark}
                    title="Nothing to show"
                />
            );
        }
        case 'unanswered': {
            return <Unanswered hands={hands} shown={shown} />;
        }
        case 'unread': {
            return (
                <Blank
                    detail={refused(shown.why, shown.marked)}
                    mark={mark}
                    title={`${entry.label} could not be read`}
                />
            );
        }
    }
}
