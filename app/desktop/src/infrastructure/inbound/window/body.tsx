import type { Aside, Block, Panel } from '@spwn/extension';
import type { ReactElement, ReactNode } from 'react';

import {
    Badge,
    Briefs,
    Cards,
    Facts,
    Field,
    Files,
    Head,
    Holds,
    Notice,
    Section,
    Shares,
    Split,
    Table,
    Tiles,
    Words,
} from '../../../../../../ui/components/package/src/index.ts';
import { celled, Pressed, rowed } from './cells.tsx';
import {
    across,
    apportioned,
    beside,
    carded,
    Coded,
    Itemized,
    parted,
    tiled,
    twigged,
} from './drawn.tsx';
import type { Drawing } from './drawn.tsx';
import { Formed } from './form.tsx';
import { aged, called, ended } from './formed.ts';
import { Icon } from './icons.tsx';
import { Walked } from './over.tsx';

function Opened({
    drawing,
    panel,
}: {
    readonly drawing: Drawing;
    readonly panel: Panel;
}): ReactElement {
    if (panel.label === '') {
        return <Blocks blocks={panel.blocks} drawing={drawing} />;
    }
    return (
        <>
            <Head
                label={panel.label}
                mark={<Icon name={panel.mark} />}
                says={panel.says}
                {...(panel.badge === undefined
                    ? {}
                    : { badge: <Badge text={panel.badge.text} tone={panel.badge.tone} /> })}
                {...(panel.actions.length === 0
                    ? {}
                    : {
                          actions: panel.actions.map((action) => (
                              <Pressed
                                  action={action}
                                  hands={drawing.hands}
                                  key={called(action)}
                                  small={false}
                              />
                          )),
                      })}
            />
            <Blocks blocks={panel.blocks} drawing={drawing} />
        </>
    );
}

function Titled({
    block,
    children,
}: {
    readonly block: { readonly aside?: Aside; readonly title: string };
    readonly children: ReactNode;
}): ReactElement {
    return (
        <Section aside={beside(block.aside)} title={block.title}>
            {children}
        </Section>
    );
}

function Listed({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'table' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Table
            aside={beside(block.aside)}
            columns={block.columns.map((label, at) => ({
                end: block.rows.some((cells) => ended(cells[at])),
                label,
            }))}
            none={block.none}
            rows={block.rows.map((cells, at) => rowed(cells, at, drawing))}
            title={block.title}
        />
    );
}

function Browsed({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'browser' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Files
            field={
                <Field
                    hint={block.sought.label}
                    label={block.sought.label}
                    text={block.sought.text}
                    type={(text) => {
                        drawing.hands.pick('sought', text);
                    }}
                />
            }
            none={block.none}
            rows={block.rows.map((twig) => twigged(twig, drawing.hands))}
        >
            <Opened drawing={drawing} panel={block.beside} />
        </Files>
    );
}

function Carded({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'cards' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Titled block={block}>
            <Cards
                across={across(block.cards)}
                cards={block.cards.map((card) => carded(card, drawing))}
            />
        </Titled>
    );
}

function Stated({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'facts' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Titled block={block}>
            <Facts
                facts={block.facts.map((fact) => ({
                    label: fact.label,
                    value:
                        fact.value.kind === 'instant'
                            ? aged(fact.value.at, drawing.read)
                            : celled(fact.value, drawing),
                }))}
            />
        </Titled>
    );
}

function Held({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'holds' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Titled block={block}>
            <Holds
                rows={block.rows.map((row, at) => ({
                    key: `${at}:${row.label}`,
                    label: row.label,
                    parts: row.parts.map((part, place) => parted(part, place, drawing.hands)),
                }))}
            />
        </Titled>
    );
}

function Parted({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'split' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Split
            main={<Blocks blocks={block.main} drawing={drawing} />}
            side={<Blocks blocks={block.side} drawing={drawing} />}
        />
    );
}

function Noticed({
    block,
    drawing,
}: {
    readonly block: Extract<Block, { readonly kind: 'split' }>;
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <Split
            main={<Blocks blocks={block.main} drawing={drawing} />}
            side={<Blocks blocks={block.side} drawing={drawing} />}
        />
    );
}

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
        case 'browser': {
            return <Browsed block={block} drawing={drawing} />;
        }
        case 'cards': {
            return <Carded block={block} drawing={drawing} />;
        }
        case 'code': {
            return <Coded block={block} />;
        }
        case 'facts': {
            return <Stated block={block} drawing={drawing} />;
        }
        case 'form': {
            return <Formed block={block} hands={drawing.hands} />;
        }
        case 'holds': {
            return <Held block={block} drawing={drawing} />;
        }
        case 'list': {
            return <Itemized block={block} drawing={drawing} />;
        }
        case 'notice': {
            return <Noticed block={block} drawing={drawing} />;
        }
        case 'shares': {
            return <Shares {...apportioned(block)} />;
        }
        case 'split': {
            return <Parted block={block} drawing={drawing} />;
        }
        case 'steps': {
            return <Walked block={block} hands={drawing.hands} key={block.on.label} />;
        }
        case 'table': {
            return <Listed block={block} drawing={drawing} />;
        }
        case 'tiles': {
            return <Tiles tiles={block.tiles.map((tile) => tiled(tile))} />;
        }
        case 'words': {
            return (
                <Titled block={block}>
                    <Words text={block.text} />
                </Titled>
            );
        }
    }
}

/** The blocks of a body, in their order, each drawn by its component. */
export function Blocks({
    blocks,
    drawing,
}: {
    readonly blocks: readonly Block[];
    readonly drawing: Drawing;
}): ReactElement {
    return (
        <>
            {blocks.map((block, at) => (
                <Drawn
                    block={block}
                    drawing={drawing}
                    key={`${at}:${block.kind}:${'title' in block ? block.title : ''}`}
                />
            ))}
        </>
    );
}
