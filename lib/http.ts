import { ValidationError } from "@/lib/errors";

/**
 * Parses a JSON request body; a malformed body is a 400, not a 500.
 * With `allowEmpty`, a missing body is treated as `{}`.
 */
export async function readJson(req: Request, { allowEmpty = false } = {}): Promise<unknown> {
  const text = await req.text();
  if (text.trim() === "") {
    if (allowEmpty) return {};
    throw new ValidationError("Request body is required");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }
}
