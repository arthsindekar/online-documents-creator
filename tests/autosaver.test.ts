import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Autosaver, type AutosaveState } from "@/lib/editor/autosaver";

function setup(save = vi.fn(async (_c: string, v: number) => ({ version: v + 1 }))) {
  const states: AutosaveState["status"][] = [];
  const saver = new Autosaver<string>(save, 0, (s) => states.push(s.status), 1000);
  return { saver, save, states };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

describe("Autosaver", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("debounces a burst of edits into one save of the latest content", async () => {
    const { saver, save } = setup();
    saver.change("a");
    await vi.advanceTimersByTimeAsync(500);
    saver.change("ab");
    await vi.advanceTimersByTimeAsync(500);
    saver.change("abc");
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("abc", 0);
  });

  it("reports unsaved → saving → saved", async () => {
    const { saver, states } = setup();
    saver.change("a");
    await vi.advanceTimersByTimeAsync(1000);
    expect(states).toEqual(["unsaved", "saving", "saved"]);
    expect(saver.hasUnsavedChanges()).toBe(false);
  });

  it("sends the version returned by the previous save", async () => {
    const { saver, save } = setup();
    saver.change("a");
    await saver.flush();
    saver.change("b");
    await saver.flush();
    expect(save.mock.calls.map((c) => c[1])).toEqual([0, 1]);
  });

  it("never runs two saves at once; edits during a save are sent right after", async () => {
    const first = deferred<{ version: number }>();
    const save = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue({ version: 2 });
    const { saver } = setup(save);

    saver.change("a");
    const flushing = saver.flush();
    saver.change("ab"); // typed while "a" is saving
    await vi.advanceTimersByTimeAsync(1000); // debounce fires, but must not start a parallel save
    expect(save).toHaveBeenCalledTimes(1);

    first.resolve({ version: 1 });
    expect(await flushing).toBe(true);
    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith("ab", 1);
  });

  it("on failure keeps the content unsaved and retry sends it again", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("Network down")).mockResolvedValue({ version: 1 });
    const { saver, states } = setup(save);
    saver.change("a");
    expect(await saver.flush()).toBe(false);
    expect(states.at(-1)).toBe("error");
    expect(saver.hasUnsavedChanges()).toBe(true);

    expect(await saver.retry()).toBe(true);
    expect(save).toHaveBeenLastCalledWith("a", 0);
    expect(states.at(-1)).toBe("saved");
  });

  it("after a failure, a newer edit replaces the failed content instead of being lost", async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue({ version: 1 });
    const { saver } = setup(save);
    saver.change("old");
    await saver.flush();
    saver.change("new");
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenLastCalledWith("new", 0);
  });

  it("stops autosaving after a 409 conflict", async () => {
    const save = vi.fn().mockRejectedValue(Object.assign(new Error("changed elsewhere"), { status: 409 }));
    const { saver, states } = setup(save);
    saver.change("a");
    await saver.flush();
    expect(states.at(-1)).toBe("conflict");

    saver.change("ab");
    await vi.advanceTimersByTimeAsync(5000);
    expect(await saver.flush()).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
  });

  const httpError = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

  it.each([
    [401, "expired"],
    [403, "no-access"],
    [404, "no-access"],
  ] as const)("stops autosaving after a %i (%s): retrying can't succeed", async (code, expected) => {
    const save = vi.fn().mockRejectedValue(httpError(code));
    const states: AutosaveState[] = [];
    const saver = new Autosaver<string>(save, 0, (s) => states.push(s), 1000);
    saver.change("a");
    await saver.flush();
    expect(states.at(-1)).toMatchObject({ status: expected, retryable: false });
    expect(saver.stopped()).toBe(true);

    saver.change("ab");
    await vi.advanceTimersByTimeAsync(5000);
    expect(await saver.retry()).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a network failure", httpError(0), true],
    ["a 500", httpError(500), true],
    ["a 503", httpError(503), true],
    ["a 413 (too large)", httpError(413), false],
    ["a 400", httpError(400), false],
  ])("after %s, offers Retry only if retrying could help", async (_label, err, retryable) => {
    const save = vi.fn().mockRejectedValueOnce(err).mockResolvedValue({ version: 1 });
    const states: AutosaveState[] = [];
    const saver = new Autosaver<string>(save, 0, (s) => states.push(s), 1000);
    saver.change("a");
    await saver.flush();
    expect(states.at(-1)).toMatchObject({ status: "error", retryable });
    expect(saver.stopped()).toBe(false);

    // Either way, the next edit is still saved.
    saver.change("ab");
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenLastCalledWith("ab", 0);
    expect(states.at(-1)?.status).toBe("saved");
  });

  it("discard() drops unsaved edits", () => {
    const { saver, save } = setup();
    saver.change("a");
    saver.discard();
    expect(saver.hasUnsavedChanges()).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(save).not.toHaveBeenCalled();
  });
});
