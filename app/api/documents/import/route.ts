import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { PayloadTooLargeError, toErrorResponse, ValidationError } from "@/lib/errors";
import { importFile } from "@/lib/import";
import { IMPORT_MAX_BYTES, IMPORT_MAX_LABEL } from "@/lib/import-rules";
import { createDocument } from "@/lib/services/documents";
import { importFormSchema } from "@/lib/validation";

export const runtime = "nodejs"; // mammoth and happy-dom need Node APIs

// Multipart boundaries and headers add a little on top of the file itself.
const MAX_REQUEST_BYTES = IMPORT_MAX_BYTES + 64 * 1024;

export async function POST(req: Request) {
  try {
    const { userId } = await requireSession();

    // Reject obviously oversized uploads before buffering the body.
    if (Number(req.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
      throw new PayloadTooLargeError(`That file is larger than ${IMPORT_MAX_LABEL}.`);
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new ValidationError('Send the file as multipart/form-data in a field named "file"');
    }
    const { file } = importFormSchema.parse({ file: form.get("file") });

    const { title, content } = await importFile({
      name: file.name,
      type: file.type,
      bytes: new Uint8Array(await file.arrayBuffer()),
    });
    const document = await createDocument(userId, { title, content });
    return NextResponse.json({ document }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
