import { RowText, Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Sizes } from '../../../../../application/fleet/composed.ts';
import { plural } from '../../../../../application/fleet/said.ts';
import { Icon } from '../../parts/icons.tsx';
import { From, isTorn, Linked, Panel, Press, titleIn } from './made.tsx';
import type { Made } from './made.tsx';
import { Picking, Sizing } from './picking.tsx';

// value: a size as the file writes it, « 8G », in the words of the window.
const saidSize = (size: string): string =>
    size.replace(/^(?<count>\d+)(?<unit>[MGT])$/u, '$<count> $<unit>B');

function sizeSaid({ cpus, disk, memory }: Sizes): string {
    return [
        ...(cpus === undefined ? [] : [plural(cpus, 'CPU')]),
        ...(memory === undefined ? [] : [`${saidSize(memory)} memory`]),
        ...(disk === undefined ? [] : [`${saidSize(disk)} disk`]),
    ].join(' · ');
}

// value: one file or image by its title, from its name alone.
function Named({ made, name }: { readonly made: Made; readonly name: string }): ReactElement {
    return <Linked made={made} piece={{ name, source: '', title: titleIn(made, name) }} />;
}

// value: the image of a file, and where it comes from when the one file it builds on does not say so already.
function Image({ made }: { readonly made: Made }): ReactElement {
    const { file, image, parents } = made.composed;
    if (image === undefined) {
        return <span>{isTorn(made.composed) ? 'Image unknown' : 'The usual image'}</span>;
    }
    const isPlain = image.from === file || (parents.length === 1 && image.from === parents[0]);
    return (
        <span>
            Image <Named made={made} name={image.name} />
            {isPlain ? null : (
                <>
                    {' · '}
                    <From from={image.from} made={made} />
                </>
            )}
        </span>
    );
}

function Parents({ made }: { readonly made: Made }): ReactElement {
    const { parents } = made.composed;
    return (
        <span className="nm">
            {parents.length === 0
                ? 'No other Machinefile'
                : parents.map((name, at) => (
                      <span key={name}>
                          {at === 0 ? '' : ', '}
                          <Named made={made} name={name} />
                      </span>
                  ))}
        </span>
    );
}

function SizeText({ made }: { readonly made: Made }): ReactElement {
    const { size } = made.composed;
    if (size !== undefined) {
        return <RowText detail={<From from={size.from} made={made} />} title={sizeSaid(size)} />;
    }
    return isTorn(made.composed) ? (
        <RowText detail="Unknown until the file is repaired" title="Size" />
    ) : (
        <RowText detail="The file sets none" title="The usual size" />
    );
}

/** What a file starts from: the files it builds on, its image and its size, each with what changes it. */
export function Base({ made }: { readonly made: Made }): ReactElement {
    const { changing, composed, library } = made;
    return (
        <Section id="base-part" title="Starts from">
            <div className="row two part">
                <Icon name="stack" />
                <div className="tx">
                    <Parents made={made} />
                    <Image made={made} />
                </div>
                <Press area="base" made={made} name="Change what it starts from" verb="Change" />
            </div>
            <Panel area="base" made={made}>
                {changing === undefined ? null : (
                    <Picking
                        area="base"
                        changing={changing}
                        composed={composed}
                        library={library}
                    />
                )}
            </Panel>
            <div className="row two part" id="size-part">
                <Icon name="machine" />
                <SizeText made={made} />
                <Press area="size" made={made} name="Change the size" verb="Change" />
            </div>
            <Panel area="size" made={made}>
                {changing === undefined ? null : (
                    <Sizing changing={changing} size={composed.size} />
                )}
            </Panel>
        </Section>
    );
}
