import { Composer } from '../../shell/composer.tsx';
import type { PageModule } from '../../shell/modules.ts';

export const module: PageModule = { Page: Composer, routes: ['compose'] };
