// Debounced, serialized autosave. Plain TypeScript (no React) so it's unit-testable with fake timers.
//
// Guarantees:
// - Edits within `delayMs` of each other become one save.
// - At most one save is in flight; edits made during a save are sent right after it.
// - A failed save keeps the content as unsaved (newer edits win) until retry or the next edit.
// - Some failures stop autosaving, because sending again can't succeed:
//   409 (changed elsewhere) → "conflict", 401 (session expired) → "expired",
//   403/404 (access revoked or doc deleted) → "no-access".
// - Other failures are "error". Only network errors and 5xx are worth retrying as-is; any
//   other 4xx (e.g. too large) is reported without a Retry, but the next edit still saves.

export type SaveStatus = "saved" | "unsaved" | "saving" | "error" | "conflict" | "expired" | "no-access";
export type AutosaveState = { status: SaveStatus; error: string | null; retryable: boolean };

const STOPPED: ReadonlySet<SaveStatus> = new Set(["conflict", "expired", "no-access"]);

function classify(err: unknown): { status: SaveStatus; retryable: boolean } {
  const code = (err as { status?: number })?.status;
  if (code === 409) return { status: "conflict", retryable: false };
  if (code === 401) return { status: "expired", retryable: false };
  if (code === 403 || code === 404) return { status: "no-access", retryable: false };
  // status 0 = network failure (see lib/api-client); undefined = not an HTTP error at all.
  const retryable = code === undefined || code === 0 || code >= 500;
  return { status: "error", retryable };
}

export type SaveFn<T> = (content: T, version: number) => Promise<{ version: number }>;

export class Autosaver<T> {
  private pending: T | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<boolean> | null = null;
  private state: AutosaveState = { status: "saved", error: null, retryable: false };

  constructor(
    private readonly save: SaveFn<T>,
    private version: number,
    private readonly onChange: (state: AutosaveState) => void,
    private readonly delayMs = 1000,
  ) {}

  /** Call on every edit. */
  change(content: T): void {
    this.pending = content;
    if (this.stopped()) return;
    if (!this.running) this.set("unsaved");
    this.clearTimer();
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  /** Save now (skipping the debounce). Resolves true when everything is saved. */
  flush(): Promise<boolean> {
    this.clearTimer();
    if (this.stopped()) return Promise.resolve(false);
    this.running ??= this.drain().finally(() => (this.running = null));
    return this.running;
  }

  retry(): Promise<boolean> {
    return this.flush();
  }

  hasUnsavedChanges(): boolean {
    return this.pending !== null || this.running !== null;
  }

  /** True once a save failed in a way that retrying can't fix (conflict, expired, no access). */
  stopped(): boolean {
    return STOPPED.has(this.state.status);
  }

  /** Drop unsaved edits (e.g. the user chose to reload after a conflict). */
  discard(): void {
    this.clearTimer();
    this.pending = null;
  }

  dispose(): void {
    this.clearTimer();
  }

  private async drain(): Promise<boolean> {
    while (this.pending !== null) {
      const content = this.pending;
      this.pending = null;
      this.set("saving");
      try {
        this.version = (await this.save(content, this.version)).version;
      } catch (err) {
        this.pending ??= content; // keep it unless a newer edit already replaced it
        const { status, retryable } = classify(err);
        this.set(status, err instanceof Error ? err.message : "Couldn't save", retryable);
        return false;
      }
    }
    this.set("saved");
    return true;
  }

  private set(status: SaveStatus, error: string | null = null, retryable = false) {
    this.state = { status, error, retryable };
    this.onChange(this.state);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
