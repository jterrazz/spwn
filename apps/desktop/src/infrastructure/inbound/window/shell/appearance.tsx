import { useEffect, useMemo, useState } from 'react';

import { Btn } from './controls.tsx';

export function Appearance() {
    const media = useMemo(() => matchMedia('(prefers-color-scheme: dark)'), []);
    const [dark, toggle] = useState(() => {
        const appearance =
            new URLSearchParams(location.search).get('appearance') ??
            localStorage.getItem('spwn.appearance');
        return appearance === 'night' || (appearance !== 'day' && media.matches);
    });
    useEffect(() => {
        const follow = (e: MediaQueryListEvent) => {
            if (localStorage.getItem('spwn.appearance') === null) {
                toggle(e.matches);
            }
        };
        media.addEventListener('change', follow);
        return () => {
            media.removeEventListener('change', follow);
        };
    }, [media]);
    useEffect(() => {
        const { dataset } = document.documentElement;
        dataset.jdTheme = 'graphite';
        dataset.jdMode = dark ? 'dark' : 'light';
        dataset.appearance = dark ? 'night' : 'day';
        return () => {
            delete dataset.jdTheme;
            delete dataset.jdMode;
            delete dataset.appearance;
        };
    }, [dark]);
    return (
        <Btn
            aria-label={dark ? 'Light appearance' : 'Dark appearance'}
            cls="sp-appearance"
            i={dark ? 'sun' : 'moon'}
            onClick={() => {
                localStorage.setItem('spwn.appearance', dark ? 'day' : 'night');
                toggle(!dark);
            }}
            title="Switch appearance"
        />
    );
}
