import { expect, test } from 'vitest';
import { tvdbIdOf } from './tvdbIdOf';

test('reads the TVDB id from new and legacy Plex agents', () => {
    expect(tvdbIdOf({ guid: 'plex://show/5d9c', Guid: [{ id: 'imdb://tt0306414' }, { id: 'tvdb://79126' }] })).toBe(79126);
    expect(tvdbIdOf({ guid: 'com.plexapp.agents.thetvdb://79126?lang=en' })).toBe(79126);
    expect(tvdbIdOf({ guid: 'plex://show/5d9c', Guid: [{ id: 'tmdb://1438' }] })).toBeNull();
    expect(tvdbIdOf({ guid: 'com.plexapp.agents.themoviedb://1438?lang=en' })).toBeNull();
});
