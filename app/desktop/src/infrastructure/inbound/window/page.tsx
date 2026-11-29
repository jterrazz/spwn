import type { ReactElement } from 'react';

import {
    Badge,
    Blank,
    Briefs,
    Loading,
    Named,
    Notice,
    Table,
    Tiles,
} from '../../../../../../ui/components/package/src/index.ts';
import type { NavigationEntry } from '../../../application/gateway/engine.ts';
import type { Block, Cell, PageDocument } from '../../../application/page/document.ts';
import type { Shown } from '../../../application/page/state.ts';
import { Icon } from './icons.tsx';

function celled(cell: Cell): ReactElement | string | undefined {
    switch (cell.kind) {
        case 'badge': {
            return cell.text === '' ? undefined : <Badge text={cell.text} tone={cell.tone} />;
        }
        case 'named': {
            return (
                <Named
                    label={cell.label}
                    mark={
                        cell.nested ? (
                            <span className="idot" data-colour={cell.mark} />
                        ) : (
                            <span className="nic">
                                <Icon name={cell.mark} />
                            </span>
                        )
                    }
                />
            );
        }
        case 'text': {
            return cell.quiet ? <span className="ui-quiet">{cell.text}</span> : cell.text;
        }
    }
}

function keyed(cells: readonly Cell[], at: number): string {
    const [first] = cells;
    const named = first?.kind === 'named' ? first.label : (first?.text ?? '');
    return `${at}:${named}`;
}

// invariant: every kind of block has its component, and the list is closed: a kind added to a document and not
// invariant: drawn here does not compile.
function Drawn({ block }: { readonly block: Block }): ReactElement {
    switch (block.kind) {
        case 'briefs': {
            return <Briefs briefs={block.briefs} none={block.none} />;
        }
        case 'notice': {
            return <Notice detail={block.detail} title={block.title} tone={block.tone} />;
        }
        case 'table': {
            return (
                <Table
                    columns={block.columns}
                    none={block.none}
                    rows={block.rows.map((cells, at) => ({
                        cells: cells.map((cell) => celled(cell)),
                        key: keyed(cells, at),
                    }))}
                    title={block.title}
                />
            );
        }
        case 'tiles': {
            return <Tiles tiles={block.tiles} />;
        }
    }
}

function Blocks({ document }: { readonly document: PageDocument }): ReactElement {
    return (
        <>
            {document.blocks.map((block, at) => (
                <Drawn
                    block={block}
                    key={`${at}:${block.kind}:${'title' in block ? block.title : ''}`}
                />
            ))}
        </>
    );
}

// invariant: an instant is said as the day and the minute of this Mac's clock; one the engine wrote in no form a
// invariant: clock reads is said as it was written, and one it did not give is said not given. No age is counted:
// invariant: the head of a page is not drawn again as time passes, and an age would go false while it stands.
export function dated(at: string | undefined): string {
    if (at === undefined) {
        return 'at a time the engine did not give';
    }
    const instant = new Date(at);
    return Number.isNaN(instant.getTime())
        ? `at ${at}`
        : `on ${instant.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}`;
}

/**
 * What the head of a page says under its name: the document's own sentence once read, its state until then. A
 * document kept says first when it was read and that it was not read since, so its sentence is read as of then.
 */
export function saying(root: string, shown: Shown): string {
    switch (shown.state) {
        case 'drawn': {
            return shown.document.says === '' ? root : shown.document.says;
        }
        case 'kept': {
            const then = `Read ${dated(shown.at)}, and not since`;
            return shown.document.says === '' ? `${then}.` : `${then}: ${shown.document.says}`;
        }
        case 'empty': {
            return `${root} · nothing yet`;
        }
        case 'loading': {
            return `${root} · reading`;
        }
        case 'lost':
        case 'unread': {
            return `${root} · not read`;
        }
        case 'unbuilt': {
            return `${root} · not built yet`;
        }
    }
}

/**
 * The body of a page the engine gives a document for, in the state it is shown in: its blocks, or one true sentence
 * in their place while it is read, when the engine refused it, when it holds nothing, and when no engine answers.
 */
export function Read({
    entry,
    shown,
}: {
    readonly entry: NavigationEntry;
    readonly shown: Exclude<Shown, { readonly state: 'unbuilt' }>;
}): ReactElement {
    const mark = <Icon name={entry.mark} />;
    switch (shown.state) {
        case 'drawn':
        case 'kept': {
            return <Blocks document={shown.document} />;
        }
        case 'empty': {
            return (
                <Blank
                    detail="The engine read it, and lists nothing."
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
        case 'unread': {
            return (
                <Blank
                    detail={
                        shown.why === undefined
                            ? 'The engine refused it, and said no more.'
                            : `The engine said: ${shown.why}`
                    }
                    mark={mark}
                    title={`${entry.label} could not be read`}
                />
            );
        }
    }
}
