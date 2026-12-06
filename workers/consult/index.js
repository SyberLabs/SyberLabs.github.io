// @ts-check
// The consultation form's Worker, `syberlabs-consult`, on syberlabs.io/consult/send (README.md here).
import { handle } from './consult.js';

export default { fetch: (/** @type {Request} */ request, /** @type {Record<string, unknown>} */ env) => handle(request, env) };
