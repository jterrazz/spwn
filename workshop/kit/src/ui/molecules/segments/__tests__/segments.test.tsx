import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/segments.design';

verify('Segments', story, { ...story.args, onSelect: story.args.onSelect ?? (() => undefined) });
