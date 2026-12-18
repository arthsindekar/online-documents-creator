import { NextResponse } from "next/server";
import { ZodError } from "zod";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "ALREADY_SHARED"
  | "PAYLOAD_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "UNPROCESSABLE"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  /** Extra machine-readable data for the client (e.g. the existing share on ALREADY_SHARED). */
  details?: Record<string, unknown>;

  constructor(
    readonly code: ErrorCode,
    readonly status: number,
    message: string,
    readonly fields?: Record<string, string[]>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message = "Invalid input", fields?: Record<string, string[]>) {
    super("VALIDATION_ERROR", 400, message, fields);
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = "You need to sign in") {
    super("UNAUTHORIZED", 401, message);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "You don't have permission to do that") {
    super("FORBIDDEN", 403, message);
  }
}
export class NotFoundError extends AppError {
  constructor(message = "Not found") {
    super("NOT_FOUND", 404, message);
  }
}
export class ConflictError extends AppError {
  constructor(message = "This was changed elsewhere. Reload to get the latest version.") {
    super("CONFLICT", 409, message);
  }
}
export class AlreadySharedError extends AppError {
  constructor(share: { userId: string; name: string; role: "VIEWER" | "EDITOR" }) {
    super("ALREADY_SHARED", 409, `${share.name} already has ${share.role === "EDITOR" ? "Editor" : "Viewer"} access.`);
    this.details = { share };
  }
}
export class PayloadTooLargeError extends AppError {
  constructor(message = "File is too large") {
    super("PAYLOAD_TOO_LARGE", 413, message);
  }
}
export class UnsupportedMediaTypeError extends AppError {
  constructor(message = "Unsupported file type") {
    super("UNSUPPORTED_MEDIA_TYPE", 415, message);
  }
}
export class UnprocessableError extends AppError {
  constructor(message = "Couldn't process that file") {
    super("UNPROCESSABLE", 422, message);
  }
}

export type ErrorBody = {
  error: { code: ErrorCode; message: string; fields?: Record<string, string[]>; details?: Record<string, unknown> };
};

/** The one place errors become HTTP responses. */
export function toErrorResponse(err: unknown): NextResponse<ErrorBody> {
  if (err instanceof ZodError) {
    err = new ValidationError("Invalid input", zodFieldErrors(err));
  }
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.fields && { fields: err.fields }),
          ...(err.details && { details: err.details }),
        },
      },
      { status: err.status },
    );
  }
  console.error(err);
  return NextResponse.json(
    { error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}

function zodFieldErrors(err: ZodError): Record<string, string[]> {
  const fields: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    (fields[key] ??= []).push(issue.message);
  }
  return fields;
}
