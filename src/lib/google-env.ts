export interface GoogleEnvStatus {
  serviceAccountEmail: boolean;
  privateKey: boolean;
  privateKeyLooksValid: boolean;
  spreadsheetId: boolean;
  allPresent: boolean;
}

export function getGoogleEnvStatus(): GoogleEnvStatus {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_PRIVATE_KEY;
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID?.trim();

  const hasPrivateKey = Boolean(privateKey?.trim());
  const normalizedKey = privateKey?.replace(/\\n/g, '\n') ?? '';
  const privateKeyLooksValid =
    hasPrivateKey &&
    normalizedKey.includes('BEGIN PRIVATE KEY') &&
    normalizedKey.includes('END PRIVATE KEY');

  return {
    serviceAccountEmail: Boolean(email),
    privateKey: hasPrivateKey,
    privateKeyLooksValid,
    spreadsheetId: Boolean(spreadsheetId),
    allPresent: Boolean(email && hasPrivateKey && spreadsheetId),
  };
}

export function assertGoogleEnv(): void {
  const status = getGoogleEnvStatus();
  const missing: string[] = [];

  if (!status.serviceAccountEmail) missing.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  if (!status.privateKey) missing.push('GOOGLE_PRIVATE_KEY');
  if (!status.spreadsheetId) missing.push('GOOGLE_SPREADSHEET_ID');

  if (missing.length > 0) {
    throw new Error(
      `Missing Google Sheets environment variables: ${missing.join(', ')}. ` +
        'Copy .env.local.example to .env.local and fill in your credentials, then restart npm run dev.'
    );
  }

  if (!status.privateKeyLooksValid) {
    throw new Error(
      'GOOGLE_PRIVATE_KEY does not look like a valid PEM key. ' +
        'It must include -----BEGIN PRIVATE KEY----- and -----END PRIVATE KEY----- with \\n for line breaks.'
    );
  }
}

export function getSpreadsheetId(): string {
  assertGoogleEnv();
  return process.env.GOOGLE_SPREADSHEET_ID!.trim();
}

export function getServiceAccountCredentials() {
  assertGoogleEnv();
  return {
    client_email: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!.trim(),
    private_key: process.env.GOOGLE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
  };
}
