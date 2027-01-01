import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/text-field.design';

verify('TextField', story, { ...story.args, onChange: story.args.onChange ?? (() => undefined) });
