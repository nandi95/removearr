import { Cron } from 'croner';
import { Agent, fetch, setGlobalDispatcher } from 'undici';

// node 24's bundled undici 7 dies with assert(!this.paused) when an upstream closes mid-body (nodejs/undici#5360),
// and everything (arr/tautulli JSON, @ctrl/plex, the art proxy) goes through global fetch. undici 8 has the fix.
// the bug is in the connection parser, which lives in the dispatcher: all undici copies share one global dispatcher
// (Symbol.for), and the bundle touches globalThis.fetch before this runs, so node's 7 had already claimed it
setGlobalDispatcher(new Agent());
globalThis.fetch = fetch as unknown as typeof globalThis.fetch;

export default defineNitroPlugin(async () => {
    // importing config already fail-fasts on missing env
    // nitro swallows plugin rejections, so a dead sqlite (e.g. unwritable volume) would otherwise serve happily
    await initDb().catch(e => {
        log.error('cannot open sqlite database', e);
        process.exit(1);
    });
    scheduler.job = new Cron(config.cronSchedule, async () => {
        await runSync();
    });
    log.info(`watch history from ${config.watchSource}`);
    log.info(`sync scheduled "${config.cronSchedule}", next run ${nextRun()}`);
});
