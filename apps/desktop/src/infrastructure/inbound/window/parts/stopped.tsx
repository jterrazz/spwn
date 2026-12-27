import type { ReactElement } from 'react';

// value: what every tab of a machine that does not run says in place of what it would read there, once and calmly: its
// value: name and the act that starts it are in the header.
export function Stopped({ known = true }: { readonly known?: boolean }): ReactElement {
    return (
        <section className="unchecked">
            <h2>This machine is {known ? 'stopped' : 'not running'}.</h2>
            <p className="t2">Start it to see what it holds.</p>
        </section>
    );
}
