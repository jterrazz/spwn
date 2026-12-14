import { Dot, Section } from '@spwn/components/graphite';
import type { Tone } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import type { Image } from '../../../../../application/fleet/model.ts';
import { servedOf } from '../../../../../application/fleet/read.ts';
import { gb } from '../../../../../application/fleet/said.ts';
import type { Route } from '../../../../../application/routes/route.ts';
import { Head } from './head.tsx';

// invariant: an image is up to date, older than the one out, fetched, or absent; one nothing uses says so, and only
// when the source serves what uses it.
export function stateOf(image: Image): readonly [Tone, string] {
    switch (image.state) {
        case 'older': {
            return ['warn', 'Out of date'];
        }
        case 'fetching': {
            return ['busy', 'Fetching…'];
        }
        case 'absent': {
            return ['off', 'Not on this device'];
        }
        default: {
            return servedOf(image.usedBy)?.length === 0
                ? ['off', 'Nothing uses it']
                : ['ok', 'Up to date'];
        }
    }
}

function ImageRow({
    image,
    update,
}: {
    readonly image: Image;
    readonly update: (image: Image) => void;
}): ReactElement {
    const [tone, word] = stateOf(image);
    const size = servedOf(image.size);
    const used = servedOf(image.usedBy);
    return (
        <tr>
            <td className="mono">{image.name}</td>
            <td>{image.system}</td>
            <td>
                <span className="st">
                    <Dot tone={tone} />
                    {word}
                </span>
            </td>
            <td className="num">{size === undefined ? '—' : gb(size)}</td>
            <td>{used === undefined || used.length === 0 ? '—' : used.join(', ')}</td>
            <td className="n1">
                {image.state === 'older' ? (
                    <button
                        className="btn sm"
                        onClick={() => {
                            update(image);
                        }}
                        type="button"
                    >
                        Update…
                    </button>
                ) : null}
            </td>
        </tr>
    );
}

export function Images({
    images,
    open,
    update,
}: {
    readonly images: readonly Image[];
    readonly open: (route: Route) => void;
    readonly update: (image: Image) => void;
}): ReactElement {
    return (
        <>
            <Head open={open} tab="images" />
            <Section title="System images">
                <div className="tscroll">
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Image</th>
                                <th>System</th>
                                <th>State</th>
                                <th className="n1 r">Size</th>
                                <th>Used by</th>
                                <th className="n1" />
                            </tr>
                        </thead>
                        <tbody>
                            {images.map((image) => (
                                <ImageRow image={image} key={image.name} update={update} />
                            ))}
                        </tbody>
                    </table>
                </div>
            </Section>
        </>
    );
}
