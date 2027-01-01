import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/brand.design';

verify('Brand', story, { ...story.args, children: 'spwn' });
