import { assertEnv } from "@/lib/env";

/** Runs once when a server instance starts, before it handles any request. */
export function register() {
  assertEnv();
}
