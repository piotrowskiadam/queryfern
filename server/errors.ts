export class AppError extends Error {
  status: number;
  code: string;
  details?: string;
  needsCredentials?: boolean;

  constructor(
    status: number,
    message: string,
    code = 'APP_ERROR',
    options: { details?: string; needsCredentials?: boolean } = {},
  ) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = options.details;
    this.needsCredentials = options.needsCredentials;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
