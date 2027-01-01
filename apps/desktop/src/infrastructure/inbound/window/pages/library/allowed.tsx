import { Section } from '@spwn/components/graphite';
import type { ReactElement } from 'react';

import { givenBy } from '../../../../../application/fleet/scoped.ts';
import { Icon } from '../../parts/icons.tsx';
import { From, isTorn } from './made.tsx';
import type { Made } from './made.tsx';

/** What the machines of a file may ask of Spwn, in plain words, and where that is changed. */
export function Allowed({ made }: { readonly made: Made }): ReactElement {
    const { composed } = made;
    const given = givenBy({
        protection: composed.protection?.held === true,
        scopes: composed.scopes?.names ?? [],
    });
    const fromOf = (title: string): string =>
        (title.startsWith('Protected') ? composed.protection?.from : composed.scopes?.from) ?? '';
    return (
        <Section title="What its machines may do">
            {given.map(({ detail, title }) => (
                <div className="row two part" key={detail}>
                    <Icon name={title.startsWith('Protected') ? 'lock' : 'key'} />
                    <div className="tx">
                        <span className="nm">{title}</span>
                        <span>
                            {`${detail} · `}
                            <From from={fromOf(title)} made={made} />
                        </span>
                    </div>
                </div>
            ))}
            {given.length === 0 ? (
                <p className="none">
                    {isTorn(composed)
                        ? 'Unknown until the file is repaired.'
                        : 'They may look at your machines, and change none.'}
                </p>
            ) : null}
            {composed.writable ? (
                <p className="none">
                    To change this, edit <code>spwn:</code> in the file, below.
                </p>
            ) : null}
        </Section>
    );
}
