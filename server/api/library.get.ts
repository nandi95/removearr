export default defineEventHandler(async () => {
    const [library, last] = await Promise.all([getLibrary(), lastSync()]);

    return { ...library, lastSync: last, nextRun: nextRun(), deleteAfterDays: config.deleteAfterDays };
});
