/* FIRST, before any app module: every write passes one guard — never sent twice, visibly
   running (the suite's write guard, vendored in kit/writeGuard.js). No axios here, fetch only. */
import { installWriteGuard } from './kit/writeGuard.js';

installWriteGuard(null);
