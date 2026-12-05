interface Container<T> { MediaContainer: { Metadata?: T[]; Directory?: T[] } }
type Item = { ratingKey: string; title: string };

const plex = async <T = unknown>(path: string, opts: { method?: 'POST' | 'PUT' | 'DELETE' } = {}) =>
    $fetch<T>(path, { ...opts, baseURL: config.plexUrl, headers: { 'X-Plex-Token': config.plexToken, Accept: 'application/json' } });

const TITLE = 'Leaving Soon';
const SUMMARY = 'These media will be leaving the platform soon.';
const MODE = { hide: -1, showItems: 2 };

const itemUri = (ratingKeys: number[]) =>
    encodeURIComponent(`server://${config.plexServerId}/com.plexapp.plugins.library/library/metadata/${ratingKeys.join(',')}`);

/** Make the collection contain exactly these rating keys. Returns what changed. */
export async function syncLeavingSoon(ratingKeys: number[]) {
    const sections = await plex<Container<{ key: string; title: string }>>('/library/sections');
    // ponytail: movie section name is the user's; env override if it ever differs
    // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing -- empty env must fall back too
    const sectionTitle = process.env.PLEX_MOVIE_SECTION || 'Films';
    const section = sections.MediaContainer.Directory?.find(s => s.title === sectionTitle);
    if (!section) throw new Error(`No "${sectionTitle}" library section in Plex`);

    const collections = await plex<Container<Item>>(`/library/sections/${section.key}/collections`);
    const collection = collections.MediaContainer.Metadata?.find(c => c.title === TITLE);

    if (!collection) {
        if (!ratingKeys.length) return { added: 0, removed: 0 };

        // plex rejects adds to a collection that was created empty, so it is born with its first items
        log.info(`Creating Plex "${TITLE}" collection with ${ratingKeys.length} movies`);
        const params = new URLSearchParams({ type: '1', title: TITLE, smart: '0', sectionId: section.key });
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
