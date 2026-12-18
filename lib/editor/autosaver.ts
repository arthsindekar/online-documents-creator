// Debounced, serialized autosave. Plain TypeScript (no React) so it's unit-testable with fake timers.
//
// Guarantees:
// - Edits within `delayMs` of each other become one save.
// - At most one save is in flight; edits made during a save are sent right after it.
// - A failed save keeps the content as unsaved (newer edits win) until retry or the next edit.
// - A 409 (document changed elsewhere) stops autosaving: retrying would only 409 again.

export type SaveStatus = "saved" | "unsaved" | "saving" | "error" | "conflict";
export type AutosaveState = { status: SaveStatus; error: string | null };

export type SaveFn<T> = (content: T, version: number) => Promise<{ version: number }>;

export class Autosaver<T> {
  private pending: T | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<boolean> | null = null;
  private state: AutosaveState = { status: "saved", error: null };

  constructor(
    private readonly save: SaveFn<T>,
    private version: number,
    private readonly onChange: (state: AutosaveState) => void,
    private readonly delayMs = 1000,
  ) {}

  /** Call on every edit. */
  change(content: T): void {
    this.pending = content;
    if (this.state.status === "conflict") return;
    if (!this.running) this.set("unsaved");
    this.clearTimer();
    this.timer = setTimeout(() => void this.flush(), this.delayMs);
  }

  /** Save now (skipping the debounce). Resolves true when everything is saved. */
  flush(): Promise<boolean> {
    this.clearTimer();
    if (this.state.status === "conflict") return Promise.resolve(false);
    this.running ??= this.drain().finally(() => (this.running = null));
    return this.running;
  }

  retry(): Promise<boolean> {
    return this.flush();
  }

  hasUnsavedChanges(): boolean {
    return this.pending !== null || this.running !== null;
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
        const conflict = (err as { status?: number })?.status === 409;
        this.set(conflict ? "conflict" : "error", err instanceof Error ? err.message : "Couldn't save");
        return false;
      }
    }
    this.set("saved");
    return true;
  }

  private set(status: SaveStatus, error: string | null = null) {
    this.state = { status, error };
    this.onChange(this.state);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
