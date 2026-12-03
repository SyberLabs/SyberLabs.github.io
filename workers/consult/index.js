// The consultation form's Worker, `syberlabs-consult`, on syberlabs.io/consult/send (README.md here).
import { handle } from './consult.js';

export default { fetch: (request, env) => handle(request, env) };
