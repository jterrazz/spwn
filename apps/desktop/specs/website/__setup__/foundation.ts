import { graphite, Specimen } from '@spwn/components/graphite/specimen';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

/** The specimen of the components of the design system, every one drawn once in the window's frame, drawn in `page`. */
export function foundation(page: Document): void {
    const style = page.createElement('style');
    style.textContent = graphite;
    page.head.append(style);
    const main = page.createElement('main');
    main.className = 'pg';
    const frame = page.createElement('div');
    frame.className = 'win';
    frame.append(main);
    page.body.append(frame);
    page.title = 'Spwn, the specimen of the components';
    createRoot(main).render(createElement(Specimen));
}
