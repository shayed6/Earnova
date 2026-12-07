import { handleApiRequest } from './router';
import { WorkersEnv } from './repositories/firestoreRest';

export default {
  async fetch(request: Request, env: WorkersEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApiRequest(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('CrestPoints Cloudflare Workers API is running.', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  },

  async scheduled(_controller: unknown, _env: WorkersEnv): Promise<void> {
    // Runs every 6 hours via [triggers] crons in wrangler.toml.
    // Keep scheduled work minimal to preserve Firebase Spark free daily read/write quotas.
  },
};
