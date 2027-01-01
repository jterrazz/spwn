import { Dot, Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { PackIn, Part } from '../../../../../application/fleet/composed.ts';
import { Icon } from '../../parts/icons.tsx';
import { Worded } from '../../parts/worded.tsx';
import { entryOf, From, Linked, Panel, Press } from './made.tsx';
import type { Made } from './made.tsx';
import { Picking } from './picking.tsx';
import { identity } from './title.ts';

// invariant: only what this file writes itself is removed here: what a parent or a pack gives is changed there.
function Removal({
    area,
    made: { changing, composed },
    part,
}: {
    readonly area: 'packs' | 'plugins';
    readonly made: Made;
    readonly part: Part;
}): null | ReactElement {
    return changing === undefined || part.from !== composed.file ? null : (
        <button
            aria-label={`Remove ${part.title}`}
            className="btn sm ghost"
            onClick={() => {
                changing.ask(area, { edit: { drop: [part.name] }, title: `Remove ${part.title}` });
            }}
            type="button"
        >
            Remove
        </button>
    );
}

function Brings({ made, pack }: { readonly made: Made; readonly pack: PackIn }): ReactNode {
    return pack.plugins.length === 0 ? null : (
        <span className="brings">
            Brings{' '}
            {pack.plugins.map((plugin, at) => (
                <span key={plugin.name}>
                    {at === 0 ? '' : ', '}
                    <Linked made={made} piece={plugin} />
                </span>
            ))}
        </span>
    );
}

function PartRow({
    area,
    made,
    part,
    children,
}: {
    readonly area: 'packs' | 'plugins';
    readonly children?: ReactNode;
    readonly made: Made;
    readonly part: Part;
}): ReactElement {
    const entry = entryOf(made, part.name);
    return (
        <div className="row two part">
            {part.problem === undefined ? (
                <Icon name={entry === undefined ? 'cube' : identity(entry).icon} />
            ) : (
                <Dot tone="bad" />
            )}
            <div className="tx">
                <span className="nm">
                    <Linked made={made} piece={part} />
                </span>
                {part.problem === undefined ? null : (
                    <span>
                        <Worded said={part.problem} />
                    </span>
                )}
                {children}
                <span>
                    <From from={part.from} made={made} />
                    {part.via === undefined ? null : ` · installed by ${part.via}`}
                </span>
            </div>
            <Removal area={area} made={made} part={part} />
        </div>
    );
}

const PIECES = {
    packs: ['Packs', 'No packs.', 'Add a pack'],
    plugins: ['Plugins', 'No plugins of its own.', 'Add a plugin'],
} as const;

/** The packs or the plugins of a file, each with where it comes from, then what adds one. */
export function Pieces({
    area,
    made,
}: {
    readonly area: 'packs' | 'plugins';
    readonly made: Made;
}): ReactElement {
    const { changing, composed, library } = made;
    const [title, none, add] = PIECES[area];
    return (
        <Section
            action={<Press area={area} made={made} name={add} verb="Add" />}
            id={`${area}-part`}
            title={title}
        >
            {area === 'packs'
                ? composed.packs.map((pack) => (
                      <PartRow
                          area={area}
                          key={`${pack.from} ${pack.name}`}
                          made={made}
                          part={pack}
                      >
                          <Brings made={made} pack={pack} />
                      </PartRow>
                  ))
                : composed.plugins.map((part) => (
                      <PartRow
                          area={area}
                          key={`${part.from} ${part.name}`}
                          made={made}
                          part={part}
                      />
                  ))}
            {composed[area].length === 0 ? <p className="none">{none}</p> : null}
            <Panel area={area} made={made}>
                {changing === undefined ? null : (
                    <Picking
                        area={area}
                        changing={changing}
                        composed={composed}
                        library={library}
                    />
                )}
            </Panel>
        </Section>
    );
}
