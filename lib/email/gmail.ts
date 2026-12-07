import crypto from 'crypto';
import { google } from 'googleapis';

export interface GmailConfig {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  senderEmail: string;
}

export type GmailSendErrorCode =
  | 'MISSING_CONFIG'
  | 'INVALID_INPUT'
  | 'OAUTH_TOKEN_INVALID'
  | 'OAUTH_CLIENT_ERROR'
  | 'GMAIL_API_ERROR';

export interface SendEmailResult {
  success: boolean;
  message: string;
  messageId?: string;
  code?: GmailSendErrorCode;
}

export interface GmailTransport {
  users: {
    messages: {
      send: (params: {
        userId: string;
        requestBody: { raw: string };
      }) => Promise<{ data?: { id?: string | null } }>;
    };
  };
}

export interface GmailEmailDependencies {
  config?: GmailConfig;
  createTransport?: (config: GmailConfig) => GmailTransport;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getAppUrl(): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`.replace(/\/$/, '');
  }
  return 'http://localhost:3000';
}

export function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, '').trim();
}

export function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function wrapBase64(base64String: string): string {
  return base64String.match(/.{1,76}/g)?.join('\r\n') || '';
}

function formatSubjectHeader(subject: string): string {
  const cleanSubject = sanitizeHeaderValue(subject);
  // Keep pure ASCII subjects unencoded for cleaner deliverability; encode only when non-ASCII is present
  if (/^[\x20-\x7E]*$/.test(cleanSubject)) {
    return cleanSubject;
  }
  const base64 = Buffer.from(cleanSubject, 'utf8').toString('base64');
  return `=?UTF-8?B?${base64}?=`;
}

function formatRfc5322Date(date: Date): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dayName = days[date.getUTCDay()];
  const dayNum = String(date.getUTCDate()).padStart(2, '0');
  const monthName = months[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${dayName}, ${dayNum} ${monthName} ${year} ${hh}:${mm}:${ss} +0000`;
}

function extractDomain(email: string): string {
  const atIndex = email.lastIndexOf('@');
  if (atIndex === -1 || atIndex === email.length - 1) {
    return 'localhost';
  }
  return sanitizeHeaderValue(email.slice(atIndex + 1)).toLowerCase();
}

export function getGmailConfig(): GmailConfig {
  if (typeof window !== 'undefined') {
    throw new Error('Gmail API credentials cannot be accessed in browser code.');
  }

  const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const refreshToken = (process.env.GOOGLE_REFRESH_TOKEN || '').trim();
  const senderEmail = sanitizeHeaderValue(process.env.GOOGLE_SENDER_EMAIL || '');

  if (!clientId || !clientSecret || !refreshToken || !senderEmail) {
    throw new Error(
      'Missing required Gmail API environment variables (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, GOOGLE_SENDER_EMAIL).'
    );
  }

  if (!EMAIL_PATTERN.test(senderEmail)) {
    throw new Error('GOOGLE_SENDER_EMAIL is not a valid email address.');
  }

  return {
    clientId,
    clientSecret,
    refreshToken,
    senderEmail,
  };
}

export function createGmailTransport(config: GmailConfig): GmailTransport {
  const oauth2Client = new google.auth.OAuth2(config.clientId, config.clientSecret);
  oauth2Client.setCredentials({ refresh_token: config.refreshToken });
  return google.gmail({ version: 'v1', auth: oauth2Client }) as unknown as GmailTransport;
}

export function buildRawMimeMessage(params: {
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  messageIdDomain?: string;
}): string {
  const from = sanitizeHeaderValue(params.from);
  const to = sanitizeHeaderValue(params.to);
  const replyTo = sanitizeHeaderValue(params.replyTo || params.from);
  const domain = sanitizeHeaderValue(params.messageIdDomain || extractDomain(from.replace(/.*<([^>]+)>.*/, '$1')));
  const messageId = `<${crypto.randomUUID()}@${domain}>`;
  const boundary = `----=_Finalytics_${crypto.randomBytes(12).toString('hex')}`;

  const textBase64 = wrapBase64(Buffer.from(params.text, 'utf8').toString('base64'));
  const htmlBase64 = wrapBase64(Buffer.from(params.html, 'utf8').toString('base64'));

  const lines = [
    `From: ${from}`,
    `Reply-To: ${replyTo}`,
    `To: ${to}`,
    `Subject: ${formatSubjectHeader(params.subject)}`,
    `Date: ${formatRfc5322Date(new Date())}`,
    `Message-ID: ${messageId}`,
    'Auto-Submitted: auto-generated',
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    textBase64,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    htmlBase64,
    '',
    `--${boundary}--`,
  ];

  return lines.join('\r\n');
}

export function buildPasswordResetEmailContent(resetUrl: string): {
  subject: string;
  html: string;
  text: string;
} {
  const safeResetUrl = sanitizeHeaderValue(resetUrl);
  const subject = 'Reset your Finalytics password';

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Reset your Finalytics password</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAF9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; color: #111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #F8FAF9; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 560px; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px;">
          <tr>
            <td style="padding: 24px 28px 18px 28px; border-bottom: 1px solid #f3f4f6;">
              <p style="margin: 0; color: #187A4E; font-size: 18px; font-weight: 700; letter-spacing: -0.2px;">
                Finalytics
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 28px;">
              <h1 style="margin: 0 0 12px 0; color: #111827; font-size: 20px; font-weight: 700; line-height: 1.3;">
                Reset Your Password
              </h1>
              <p style="margin: 0 0 20px 0; color: #374151; font-size: 15px; line-height: 1.6;">
                A password reset was requested for your Finalytics account. Use the button below to choose a new password.
              </p>

              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 24px 0;">
                <tr>
                  <td>
                    <a href="${safeResetUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background-color: #187A4E; color: #ffffff; padding: 12px 24px; border-radius: 8px; font-size: 15px; font-weight: 600; text-decoration: none;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0 0 16px 0; color: #374151; font-size: 13px; line-height: 1.5;">
                This link expires in 15 minutes and can only be used once.
              </p>

              <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 13px; line-height: 1.5;">
                If the button does not work, copy and paste this link into your browser:
              </p>
              <p style="margin: 0 0 20px 0; color: #187A4E; font-size: 12px; line-height: 1.5; word-break: break-all;">
                ${safeResetUrl}
              </p>

              <hr style="border: none; border-top: 1px solid #f3f4f6; margin: 20px 0;" />

              <p style="margin: 0; color: #6b7280; font-size: 12px; line-height: 1.6;">
                If you did not request a password reset, you can ignore this email. Your password will remain unchanged.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding: 16px 28px; background-color: #F9FAFB; border-top: 1px solid #f3f4f6;">
              <p style="margin: 0; color: #6b7280; font-size: 11px; line-height: 1.5;">
                Finalytics Account Security Notification
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    'Finalytics — Account Security',
    '',
    'Reset Your Password',
    '',
    'A password reset was requested for your Finalytics account.',
    'Open the link below to set a new password:',
    '',
    safeResetUrl,
    '',
    'This link expires in 15 minutes and can only be used once.',
    '',
    'If you did not request a password reset, you can ignore this email. Your password will remain unchanged.',
  ].join('\n');

  return { subject, html, text };
}

function extractSafeErrorInfo(error: unknown): {
  status?: number;
  oauthError?: string;
  reason?: string;
} {
  if (!error || typeof error !== 'object') {
    return { reason: 'Unknown error' };
  }

  const errObj = error as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    response?: {
      status?: unknown;
      data?: {
        error?: unknown;
        error_description?: unknown;
      };
    };
  };

  const status =
    typeof errObj.status === 'number'
      ? errObj.status
      : typeof errObj.response?.status === 'number'
      ? errObj.response.status
      : typeof errObj.code === 'number'
      ? errObj.code
      : undefined;

  const oauthError =
    typeof errObj.response?.data?.error === 'string'
      ? errObj.response.data.error
      : undefined;

  const rawReason =
    typeof errObj.response?.data?.error_description === 'string'
      ? errObj.response.data.error_description
      : typeof errObj.message === 'string'
      ? errObj.message
      : 'Gmail API request failed';

  // Redact any accidental bearer tokens or long query secrets from error strings
  const reason = rawReason
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/token=[A-Za-z0-9._-]+/gi, 'token=[REDACTED]');

  return { status, oauthError, reason };
}

export function classifyGmailError(error: unknown): {
  code: GmailSendErrorCode;
  logMessage: string;
  publicMessage: string;
} {
  const { status, oauthError, reason } = extractSafeErrorInfo(error);
  const normalizedOAuth = (oauthError || '').toLowerCase();
  const normalizedReason = (reason || '').toLowerCase();

  if (
    normalizedOAuth === 'invalid_grant' ||
    normalizedReason.includes('invalid_grant') ||
    normalizedReason.includes('token has been expired or revoked')
  ) {
    return {
      code: 'OAUTH_TOKEN_INVALID',
      logMessage:
        '[FINLYTICS EMAIL] Gmail OAuth refresh token is invalid or expired (invalid_grant). Reauthorize the sender account to obtain a new GOOGLE_REFRESH_TOKEN.',
      publicMessage: 'Unable to send password reset email right now. Please try again later.',
    };
  }

  if (
    normalizedOAuth === 'invalid_client' ||
    normalizedOAuth === 'unauthorized_client' ||
    normalizedReason.includes('invalid_client')
  ) {
    return {
      code: 'OAUTH_CLIENT_ERROR',
      logMessage: `[FINLYTICS EMAIL] Gmail OAuth client configuration error (${oauthError || 'invalid_client'}).`,
      publicMessage: 'Unable to send password reset email right now. Please try again later.',
    };
  }

  return {
    code: 'GMAIL_API_ERROR',
    logMessage: `[FINLYTICS EMAIL] Gmail API send failed (status=${status ?? 'unknown'}): ${reason}`,
    publicMessage: 'Failed to send password reset email.',
  };
}

export async function sendPasswordResetEmail(
  toEmail: string,
  resetToken: string,
  deps?: GmailEmailDependencies
): Promise<SendEmailResult> {
  const recipient = sanitizeHeaderValue(toEmail || '');
  if (!recipient || !EMAIL_PATTERN.test(recipient) || !resetToken) {
    return {
      success: false,
      code: 'INVALID_INPUT',
      message: 'Invalid recipient email or reset token.',
    };
  }

  let config: GmailConfig;
  try {
    config = deps?.config || getGmailConfig();
  } catch (configError) {
    const { reason } = extractSafeErrorInfo(configError);
    console.error(`[FINLYTICS EMAIL] Configuration error: ${reason}`);
    return {
      success: false,
      code: 'MISSING_CONFIG',
      message: 'Email service is not configured.',
    };
  }

  const baseUrl = getAppUrl();
  const resetUrl = `${baseUrl}/auth/reset-password?token=${encodeURIComponent(resetToken)}`;
  const { subject, html, text } = buildPasswordResetEmailContent(resetUrl);

  const senderHeader = `"Finalytics" <${config.senderEmail}>`;
  const rawMime = buildRawMimeMessage({
    from: senderHeader,
    replyTo: senderHeader,
    to: recipient,
    subject,
    text,
    html,
    messageIdDomain: extractDomain(config.senderEmail),
  });

  const encodedMessage = encodeBase64Url(rawMime);

  try {
    const gmail = deps?.createTransport
      ? deps.createTransport(config)
      : createGmailTransport(config);

    const response = await gmail.users.messages.send({
      userId: 'me',
      requestBody: {
        raw: encodedMessage,
      },
    });

    const messageId = response?.data?.id || undefined;
    console.log('[FINLYTICS EMAIL] Password reset email sent via Gmail API.', {
      messageId,
    });

    return {
      success: true,
      messageId,
      message: 'Password reset link sent to your email.',
    };
  } catch (error) {
    const classified = classifyGmailError(error);
    console.error(classified.logMessage);
    return {
      success: false,
      code: classified.code,
      message: classified.publicMessage,
    };
  }
}
