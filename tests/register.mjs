// Lets `node --test` load the app's TypeScript the way Next does ("@/…" and imports without ".ts").
import { register } from 'node:module';

register('./resolve.mjs', import.meta.url);
