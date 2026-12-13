import type { Library } from '#shared/types';
import type { Movie, TagDetailsResource } from '../types/radarr';
import type { Series, SeriesTagDetails } from '../types/sonarr';

export const requester = (tags: { label: string }[] | undefined) => tags?.[0] ? stripTagPrefix(tags[0].label) : null;

/** Everything the UI and the sync need, joined from Radarr, Sonarr and the watch source, with a status per item. */
export async function getLibrary(): Promise<Library> {
    const [movies, series, movieTags, seriesTags, watch] = await Promise.all([
        radarrRequest<Movie[]>('movie'),
        sonarrRequest<Series[]>('series'),
        radarrRequest<TagDetailsResource[]>('tag/detail'),
        sonarrRequest<SeriesTagDetails[]>('tag/detail'),
        watchSource.fetch()
    ]);

    const raw = {
        movies: movies.filter(movie => movie.hasFile).map(movie => {
            const played = watch.movies.get(watchSource.movieKey(movie));

            return {
                id: movie.id,
                title: movie.title,
                year: movie.year,
                size: movie.statistics.sizeOnDisk,
                added: movie.added,
                ratingKey: played?.ratingKey ?? null,
                lastPlayed: played?.lastPlayed ?? null,
                requestedBy: requester(movieTags.filter(tag => tag.movieIds.includes(movie.id))),
                watchedBy: played?.watchedBy ?? []
            };
        }),
        series: series.map(show => {
            const showKey = watchSource.seriesKey(show);
            const showSeasons = watch.seasons.filter(w => w.showKey === showKey);
            const seasons = show.seasons.filter(season => season.statistics.episodeFileCount > 0).map(season => {
                const watched = showSeasons.find(w => w.seasonNumber === season.seasonNumber);

                return {
                    seasonNumber: season.seasonNumber,
                    size: season.statistics.sizeOnDisk,
                    episodes: season.statistics.episodeFileCount,
                    lastActivity: watched?.lastActivity ?? null,
                    // "watched the season" = fully watched at least as many distinct episodes as there are files
                    watchedBy: Object.entries(watched?.watchedEpisodesByUser ?? {})
                        .filter(([, episodes]) => episodes.size >= season.statistics.episodeFileCount)
                        .map(([user]) => user)
                };
            });

            return {
                id: show.id,
                tvdbId: show.tvdbId,
                title: show.title,
                year: show.year,
                size: seasons.reduce((acc, s) => acc + s.size, 0),
                added: show.added,
                lastPlayed: Math.max(0, ...showSeasons.map(w => w.lastActivity)) || null,
                requestedBy: requester(seriesTags.filter(tag => tag.seriesIds.includes(show.id))),
                watchedBy: [...new Set(seasons.flatMap(s => s.watchedBy))],
                seasons
            };
        }).filter(show => show.seasons.length > 0)
    };

    return computeCandidates(raw, config.deleteAfterDays, await listSnoozes());
}
