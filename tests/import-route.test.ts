import { beforeEach, describe, expect, it, vi } from "vitest";
import { UnauthorizedError } from "@/lib/errors";

const requireSession = vi.hoisted(() => vi.fn());
const createDocument = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session", () => ({ requireSession }));
vi.mock("@/lib/services/documents", () => ({ createDocument }));

const { POST, runtime } = await import("@/app/api/documents/import/route");

function upload(file?: File, headers?: Record<string, string>) {
  const body = new FormData();
  if (file) body.append("file", file);
  return POST(new Request("http://t/api/documents/import", { method: "POST", body, headers }));
}

beforeEach(() => {
  vi.clearAllMocks();
  requireSession.mockResolvedValue({ userId: "u1" });
  createDocument.mockResolvedValue({ id: "d1", title: "notes" });
});

describe("POST /api/documents/import", () => {
  it("runs on the Node.js runtime", () => expect(runtime).toBe("nodejs"));

  it("creates a document titled after the file and returns 201", async () => {
    const res = await upload(new File(["hello\nworld"], "notes.txt", { type: "text/plain" }));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ document: { id: "d1", title: "notes" } });
    const [userId, input] = createDocument.mock.calls[0];
    expect(userId).toBe("u1");
    expect(input.title).toBe("notes");
    expect(input.content.content).toHaveLength(2);
  });

  it("401 without a session", async () => {
    requireSession.mockRejectedValue(new UnauthorizedError());
    expect((await upload(new File(["x"], "a.txt", { type: "text/plain" }))).status).toBe(401);
  });

  it("400 when no file is sent", async () => {
    const res = await upload();
    expect(res.status).toBe(400);
    expect((await res.json()).error.fields.file[0]).toBe("Choose a file to import");
  });

  it("400 when the body isn't multipart", async () => {
    const res = await POST(new Request("http://t", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }));
    expect(res.status).toBe(400);
  });

  it("415 for an unsupported type, even if the client lies about the extension's MIME", async () => {
    expect((await upload(new File(["x"], "a.pdf", { type: "application/pdf" }))).status).toBe(415);
    expect((await upload(new File(["x"], "a.txt", { type: "image/png" }))).status).toBe(415);
    expect(createDocument).not.toHaveBeenCalled();
  });

  it("400 for an empty file", async () => {
    const res = await upload(new File([], "a.txt", { type: "text/plain" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toBe("That file is empty.");
  });

  it("413 from Content-Length before the body is read", async () => {
    const res = await upload(new File(["x"], "a.txt", { type: "text/plain" }), { "content-length": String(10 * 1024 * 1024) });
    expect(res.status).toBe(413);
  });

  it("422 for a corrupt .docx", async () => {
    const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    const res = await upload(new File(["not a zip"], "broken.docx", { type: DOCX }));
    expect(res.status).toBe(422);
    expect((await res.json()).error.message).toMatch(/damaged/);
  });
});
