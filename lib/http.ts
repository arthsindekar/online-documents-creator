import { ValidationError } from "@/lib/errors";

/** Parses a JSON request body; a malformed body is a 400, not a 500. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }
}
