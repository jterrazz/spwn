import { journeys, stories } from '@jterrazz/design/workshop/stories';
import { Stage } from '@jterrazz/design/workshop/web';
import type { LookProps } from '@jterrazz/design/workshop/web';
import { createRoot } from 'react-dom/client';

import { Room } from './room';

import '@spwn/components/graphite.css';
import '@spwn/components/float.css';
import '@parts/parts.css';
import '@window/machine.css';
import { themes } from './themes';

function Look({ children, style, theme, tokens, textScale = 1 }: LookProps) {
    const values = { ...themes[theme === 'light' ? 'light' : 'dark'], ...tokens };
    const variables = Object.fromEntries(Object.entries(values).map(([k, v]) => [`--${k}`, v]));
    return (
        <div
            data-jd-mode={theme === 'light' ? 'light' : 'dark'}
            data-jd-theme="graphite"
            style={{
                ...variables,
                background: 'var(--canvas)',
                color: 'var(--t1)',
                zoom: textScale,
                ...style,
            }}
        >
            {children}
        </div>
    );
}
const root = document.querySelector('#root');
if (root) {
    const stage = createRoot(root);
    stage.render(<Stage journeys={journeys} Look={Look} Room={Room} stories={stories} />);
    import.meta.hot?.dispose(() => {
        stage.unmount();
    });
}
