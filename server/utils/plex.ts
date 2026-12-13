interface Container<T> { MediaContainer: { Metadata?: T[]; Directory?: T[] } }
type Item = { ratingKey: string; title: string };

const plex = async <T = unknown>(path: string, opts: { method?: 'POST' | 'PUT' | 'DELETE' } = {}) =>
    $fetch<T>(path, { ...opts, baseURL: config.plexUrl, headers: { 'X-Plex-Token': config.plexToken, Accept: 'application/json' } });

const TITLE = 'Leaving Soon';
const SUMMARY = 'These media will be leaving the platform soon.';
const MODE = { hide: -1, showItems: 2 };

const itemUri = (ratingKeys: number[]) =>
    encodeURIComponent(`server://${config.plexServerId}/com.plexapp.plugins.library/library/metadata/${ratingKeys.join(',')}`);

export type Section = { key: string; title: string; type: 'movie' | 'show' };

/** The section named `title`, or the first one of `type` when no title is configured (undefined if there is none). */
async function findSection(type: Section['type'], title: string | undefined) {
    const sections = await plex<Container<Section>>('/library/sections');
    const section = sections.MediaContainer.Directory?.find(s => title ? s.title === title : s.type === type);
    // a configured name that is missing is a mistake; no library of the type just means nothing to sync
    if (!section && title) throw new Error(`No "${title}" library section in Plex`);

    return section;
}

/* eslint-disable @typescript-eslint/prefer-nullish-coalescing -- empty env must fall back too */
// ponytail: movie section name is the user's; env override if it ever differs
export const movieSection = async () => findSection('movie', process.env.PLEX_MOVIE_SECTION || 'Films');
export const tvSection = async () => findSection('show', process.env.PLEX_TV_SECTION || undefined);
/* eslint-enable @typescript-eslint/prefer-nullish-coalescing */

/** Plex rating keys of the shows in `section`, keyed by TVDB id. */
export async function showKeysByTvdb(section: Section) {
    const shows = await plex<Container<Item & Parameters<typeof tvdbIdOf>[0]>>(`/library/sections/${section.key}/all?type=2&includeGuids=1`);
    const keys = new Map<number, number>();
    for (const show of shows.MediaContainer.Metadata ?? []) {
        const tvdb = tvdbIdOf(show);
        if (tvdb) keys.set(tvdb, Number(show.ratingKey));
    }

    return keys;
}

/** Make the section's collection contain exactly these rating keys. Returns what changed. */
export async function syncLeavingSoon(section: Section, ratingKeys: number[]) {
    const collections = await plex<Container<Item>>(`/library/sections/${section.key}/collections`);
    const collection = collections.MediaContainer.Metadata?.find(c => c.title === TITLE);

    if (!collection) {
        if (!ratingKeys.length) return { added: 0, removed: 0 };

        // plex rejects adds to a collection that was created empty, so it is born with its first items
        log.info(`Creating Plex "${TITLE}" collection in ${section.title} with ${ratingKeys.length} items`);
        const params = new URLSearchParams({ type: section.type === 'movie' ? '1' : '2', title: TITLE, smart: '0', sectionId: section.key });
        const created = await plex<Container<Item>>(`/library/collections?${params}&uri=${itemUri(ratingKeys)}`, { method: 'POST' });
        const key = created.MediaContainer.Metadata![0]!.ratingKey;
        await plex(`/library/sections/${section.key}/all?type=18&id=${key}&summary.value=${encodeURIComponent(SUMMARY)}`, { method: 'PUT' });
        await plex(`/library/collections/${key}/prefs?collectionMode=${MODE.showItems}`, { method: 'PUT' });

        return { added: ratingKeys.length, removed: 0 };
    }

    const children = await plex<Container<Item>>(`/library/collections/${collection.ratingKey}/children`);
    const items = children.MediaContainer.Metadata ?? [];
    const current = new Set(items.map(item => Number(item.ratingKey)));
    const wanted = new Set(ratingKeys);

    const add = ratingKeys.filter(key => !current.has(key));
    const remove = items.filter(item => !wanted.has(Number(item.ratingKey)));

    if (add.length) await plex(`/library/collections/${collection.ratingKey}/items?uri=${itemUri(add)}`, { method: 'PUT' });
    await Promise.all(remove.map(async item => plex(`/library/collections/${collection.ratingKey}/children/${item.ratingKey}`, { method: 'DELETE' })));

    // hide the collection when it is empty, show it when it is not
    const before = items.length > 0;
    const after = wanted.size > 0;
    if (before !== after) {
        await plex(`/library/collections/${collection.ratingKey}/prefs?collectionMode=${after ? MODE.showItems : MODE.hide}`, { method: 'PUT' });
    }

    return { added: add.length, removed: remove.length };
}
