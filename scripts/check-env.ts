// Fails with a message naming each missing variable. The server runs the same check at startup.
import { assertEnv } from "../lib/env";

try {
  assertEnv();
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
