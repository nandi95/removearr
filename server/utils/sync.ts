import type { Cron } from 'croner';
import type { Status, SyncRun } from '#shared/types';
import type { Section } from './plex';

export const scheduler = { job: null as Cron | null };
let running: Promise<SyncRun> | null = null;

/** Compute candidates and mirror soon/deletable movies and shows into the Plex "Leaving Soon" collections. Never deletes. */
export async function runSync(): Promise<SyncRun> {
    return running ??= (async () => {
        const at = new Date().toISOString();
        const base = { at, ok: false, error: null, deletableCount: 0, soonCount: 0, deletableBytes: 0, soonBytes: 0, libraryBytes: 0, plexAdded: 0, plexRemoved: 0 };

        try {
            await pruneSnoozes();
            const library = await getLibrary();
            const seasons = library.series.flatMap(s => s.seasons);
            const items = [...library.movies, ...seasons];
            const sum = (status: string) => items.filter(i => i.status === status).reduce((acc, i) => acc + i.size, 0);
            const stats = {
                deletableCount: items.filter(i => i.status === 'deletable').length,
                soonCount: items.filter(i => i.status === 'soon').length,
                deletableBytes: sum('deletable'),
                soonBytes: sum('soon'),
                libraryBytes: items.reduce((acc, i) => acc + i.size, 0)
            };

            // plex is best effort: the candidate numbers are still worth recording if it is down
            const leaving = (status: Status) => status === 'soon' || status === 'deletable';
            const targets = {
                movies: {
                    section: movieSection,
                    ratingKeys: async () => library.movies.filter(m => leaving(m.status) && m.ratingKey).map(m => m.ratingKey!)
                },
                // ponytail: whole show goes in when any season is leaving; Plex collections are per show, not per season
                tv: {
                    section: tvSection,
                    ratingKeys: async (section: Section) => {
                        const keys = await showKeysByTvdb(section);
                        const shows = library.series.filter(s => leaving(s.status));
                        const missing = shows.filter(s => !keys.has(s.tvdbId)).map(s => s.title);
                        if (missing.length) log.warn(`No Plex show in "${section.title}" for: ${missing.join(', ')}`);

                        return shows.flatMap(s => keys.get(s.tvdbId) ?? []);
                    }
                }
            };
            const plex = { added: 0, removed: 0 };
            const errors: string[] = [];
            for (const [name, target] of Object.entries(targets)) {
                try {
                    const section = await target.section();
                    if (!section) continue;
                    const changed = await syncLeavingSoon(section, await target.ratingKeys(section));
                    plex.added += changed.added;
                    plex.removed += changed.removed;
                } catch (e) {
                    errors.push(`Plex ${name}: ${e instanceof Error ? e.message : String(e)}`);
                    log.error(`plex ${name} sync failed`, e);
                }
            }
            const error = errors.join('; ') || null;

            const run = await recordSync({ ...base, ...stats, ok: !error, error, plexAdded: plex.added, plexRemoved: plex.removed });
            log.info(`sync: ${run.deletableCount} deletable, ${run.soonCount} soon, plex +${run.plexAdded} -${run.plexRemoved}${error ? ' (plex failed)' : ''}`);

            return run;
        } catch (error) {
            log.error('sync failed', error);

            return recordSync({ ...base, error: String(error) });
        } finally {
            running = null;
        }
    })();
}

export const nextRun = () => scheduler.job?.nextRun()?.toISOString() ?? null;
