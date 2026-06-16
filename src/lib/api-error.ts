import { NextResponse } from 'next/server';

interface GaxiosLikeError {
  message?: string;
  code?: string | number;
  response?: {
    status?: number;
    statusText?: string;
    data?: unknown;
  };
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

export function logApiError(context: string, err: unknown): void {
  const message = extractErrorMessage(err);
  const gaxios = err as GaxiosLikeError;

  if (gaxios?.response) {
    console.error(`[API ${context}] Google Sheets request failed`, {
      message,
      code: gaxios.code,
      status: gaxios.response.status,
      statusText: gaxios.response.statusText,
      data: gaxios.response.data,
    });
    return;
  }

  console.error(`[API ${context}]`, {
    message,
    stack: err instanceof Error ? err.stack : undefined,
  });
}

export function apiErrorResponse(context: string, err: unknown, fallbackMessage: string) {
  logApiError(context, err);
  const detail = extractErrorMessage(err);

  return NextResponse.json(
    {
      error: fallbackMessage,
      context,
      detail: process.env.NODE_ENV === 'development' ? detail : undefined,
    },
    { status: 500 }
  );
}
