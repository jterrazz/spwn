import type { ReactElement } from 'react';

/**
 * A whole cut in its shares, in a card: one bar, each share its length in its colour and what is left at its end,
 * then each share by its label and what it holds, and what is left in a few words.
 */
export function Shares({
    parts,
    rest,
}: {
    readonly parts: readonly {
        readonly colour: string;
        readonly label: string;
        readonly text: string;
        readonly weight: number;
    }[];
    readonly rest: { readonly text: string; readonly weight: number };
}): ReactElement {
    return (
        <div className="ui-card">
            <div aria-hidden="true" className="ui-share">
                {parts.map((part) => (
                    <i
                        data-colour={part.colour}
                        key={part.label}
                        style={{ flexGrow: part.weight }}
                    />
                ))}
                <i className="ui-rest" style={{ flexGrow: rest.weight }} />
            </div>
            <div className="ui-legend">
                {parts.flatMap((part) => [
                    <span className="ui-shared" key={`${part.label}:label`}>
                        <i data-colour={part.colour} />
                        {part.label}
                    </span>,
                    <span className="ui-dim" key={`${part.label}:text`}>
                        {part.text}
                    </span>,
                ])}
                <span className="ui-dim">{rest.text}</span>
            </div>
        </div>
    );
}
