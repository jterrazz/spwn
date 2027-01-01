import { verify } from '../../../../../../src/__tests__/verify';
import story from '../__design__/search-button.design';

verify('SearchButton', story, { ...story.args, shortcut: '⌘K', onPress: () => undefined });
