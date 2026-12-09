import { expect, test } from 'vitest';
import foldTracearr from './foldTracearr';
import type { WatchedMedia } from '../types/tracearr';

const row = (overrides: Partial<WatchedMedia>): WatchedMedia => ({
    tmdb_id: null, show_tvdb_id: null, season_number: null, episode_number: null, last_watched_day: '2026-01-10', ...overrides
});
const episode = (episodeNumber: number, overrides: Partial<WatchedMedia> = {}) =>
    row({ show_tvdb_id: 79126, season_number: 1, episode_number: episodeNumber, ...overrides });

const movie = { server_type: 'plex', media_type: 'movie', tmdb_id: 438631, tvdb_id: null };
const show = { server_type: 'plex', media_type: 'show', tmdb_id: null, tvdb_id: 79126, rating_key: '200' };

const now = Date.parse('2026-02-01T12:00:00Z');
const jan10 = Date.parse('2026-01-10T12:00:00Z') / 1000;

test('folds per-user rows into movies and seasons', () => {
    const { movies, seasons } = foldTracearr({
        items: [
            { ...movie, server_type: 'jellyfin', rating_key: '9' },
            { ...movie, rating_key: '100' }
        ],
        streams: [],
        anyone: {
            movies: [row({ tmdb_id: 438631 }), row({ tmdb_id: null })],
            episodes: [episode(1), episode(2, { last_watched_day: '2026-01-20' }), episode(1, { show_tvdb_id: null })]
        },
        users: [
            { name: 'alice', movies: [row({ tmdb_id: 438631 })], episodes: [episode(1), episode(2)] },
            { name: 'bob', movies: [], episodes: [episode(1)] }
        ]
    }, now);

    // rating key comes from the plex copy, last played is midday of the reported day
    expect(movies.get('438631')).toEqual({ ratingKey: 100, lastPlayed: jan10, watchedBy: ['alice'] });
    expect(movies.size).toBe(1);

    expect(seasons).toHaveLength(1);
    expect(seasons[0]!.showKey).toBe('79126');
    expect(seasons[0]!.lastActivity).toBe(jan10 + 10 * 86400);
    expect(seasons[0]!.watchedEpisodesByUser.alice!.size).toBe(2);
    expect(seasons[0]!.watchedEpisodesByUser.bob!.size).toBe(1);
});

test('a play today is not dated in the future', () => {
    const { movies } = foldTracearr({
        items: [], streams: [], anyone: { movies: [row({ tmdb_id: 1, last_watched_day: '2026-02-01' })], episodes: [] }, users: []
    }, now);

    expect(movies.get('1')!.lastPlayed).toBe(now / 1000);
});

test('a session in progress counts as activity now', () => {
    const { movies, seasons } = foldTracearr({
        items: [{ ...movie, rating_key: '100' }, show],
        streams: [
            { media_type: 'movie', rating_key: '100', grandparent_rating_key: null, season_number: null },
            { media_type: 'episode', rating_key: '201', grandparent_rating_key: '200', season_number: 1 },
            // not in the library list: ignored
            { media_type: 'movie', rating_key: '999', grandparent_rating_key: null, season_number: null }
        ],
        anyone: { movies: [row({ tmdb_id: 438631 })], episodes: [episode(1)] },
        users: [{ name: 'alice', movies: [row({ tmdb_id: 438631 })], episodes: [] }]
    }, now);

    expect(movies.get('438631')).toEqual({ ratingKey: 100, lastPlayed: now / 1000, watchedBy: ['alice'] });
    expect(movies.size).toBe(1);
    expect(seasons[0]!.lastActivity).toBe(now / 1000);
});

test('identities whose names normalise the same are one watcher', () => {
    const { movies, seasons } = foldTracearr({
        items: [], streams: [],
        anyone: { movies: [row({ tmdb_id: 438631 })], episodes: [episode(1), episode(2)] },
        users: [
            { name: 'bob', movies: [row({ tmdb_id: 438631 })], episodes: [episode(1)] },
            { name: 'Bob', movies: [row({ tmdb_id: 438631 })], episodes: [episode(2)] }
        ]
    }, now);

    expect(movies.get('438631')!.watchedBy).toEqual(['bob']);
    expect(seasons[0]!.watchedEpisodesByUser.bob!.size).toBe(2);
});
