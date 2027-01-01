import { useState } from 'react';

import type { Entry } from './catalogue';

type Props = { item: NonNullable<Entry['flow']>; dark: boolean };
function openOverlay(
    frame: HTMLIFrameElement,
    item: Props['item'],
    setError: (value: boolean) => void,
) {
    const doc = frame.contentDocument;
    if (!doc || !item.overlay) {
        return;
    }
    let tries = 0;
    const ready = () => {
        if (!frame.isConnected) {
            return;
        }
        const target = [...doc.querySelectorAll<HTMLButtonElement>('button')].find((el) =>
            item.overlay === 'search'
                ? el.matches('.top .find')
                : el.textContent?.trim() === 'New machine',
        );
        if (target) {
            target.click();
            return;
        }
        if (++tries < 70) {
            setTimeout(ready, 70);
        } else {
            setError(true);
        }
    };
    ready();
}
export function Flow({ item, dark }: { item: NonNullable<Entry['flow']>; dark: boolean }) {
    const [width, setWidth] = useState(0);
    const [run, setRun] = useState(0);
    const [error, setError] = useState(false);
    // invariant: only mount the bundled proof page. The overlay driver needs access to its DOM.
    if (!item.route.startsWith('?')) {
        throw new Error('Expected the local proof page');
    }
    const route = `./${item.route.replace('#', `&appearance=${dark ? 'night' : 'day'}#`)}`;
    return (
        <div className="ds-flow">
            <div className="ds-tools">
                <strong>{item.name}</strong>
                <select
                    aria-label="Viewport"
                    onChange={(e) => {
                        setWidth(Number(e.target.value));
                    }}
                    value={width}
                >
                    <option value="0">Fit window</option>
                    <option value="390">390 px</option>
                    <option value="768">768 px</option>
                    <option value="1360">1360 px</option>
                </select>
                <button
                    onClick={() => {
                        setRun(run + 1);
                        setError(false);
                    }}
                    type="button"
                >
                    Restart
                </button>
                <a href={route} rel="noreferrer" target="_blank">
                    Open app ↗
                </a>
            </div>
            {error && <p>Open the dialog in the app or restart.</p>}
            <div>
                {/* oxlint-disable-next-line react/iframe-missing-sandbox -- only the bundled same-origin proof runs here, the driver reads its DOM */}
                <iframe
                    key={route + run}
                    onLoad={(e) => {
                        openOverlay(e.currentTarget, item, setError);
                    }}
                    referrerPolicy="no-referrer"
                    src={route}
                    style={{ width: width || '100%' }}
                    title={item.name}
                />
            </div>
        </div>
    );
}
