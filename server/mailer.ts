import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { getFapshiConfig } from './fapshi';

function getSigningSecret(): string {
  return (
    process.env.DOWNLOAD_TOKEN_SECRET ||
    process.env.FAPSHI_WEBHOOK_SECRET ||
    process.env.FAPSHI_COLLECTION_APIKEY ||
    'lungobay-cameroon-signed-download-secret-v1'
  );
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

/**
 * Generates an HMAC-SHA256 signed download token so buyers can click
 * permanent download links right from their email inbox on any device.
 */
export function createSignedDownloadToken(payload: {
  transactionId: string;
  trackId: string;
  kind: 'track' | 'receipt';
}): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySignedDownloadToken(
  token: string
): { transactionId: string; trackId: string; kind: 'track' | 'receipt' } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as {
      transactionId: string;
      trackId: string;
      kind: 'track' | 'receipt';
    };
  } catch {
    return null;
  }
}

export interface SendPurchaseEmailInput {
  toEmail: string;
  buyerName?: string | null;
  transactionId: string;
  fapshiTransId?: string | null;
  itemTitle: string;
  artistName: string;
  itemType: string;
  licenseTier?: string | null;
  amountXaf: number;
  tracks: Array<{ id: string; title: string }>;
}

export interface SendPurchaseEmailResult {
  status: 'SENT' | 'QUEUED_SMTP_NOT_CONFIGURED' | 'FAILED';
  downloadLinks: Array<{ trackId: string; title: string; url: string }>;
  receiptUrl: string;
  errorMessage?: string;
}

export async function sendPurchaseDeliveryEmail(
  input: SendPurchaseEmailInput
): Promise<SendPurchaseEmailResult> {
  const { appUrl } = getFapshiConfig();

  const downloadLinks = input.tracks.map((tr) => {
    const tok = createSignedDownloadToken({
      transactionId: input.transactionId,
      trackId: tr.id,
      kind: 'track',
    });
    return {
      trackId: tr.id,
      title: tr.title,
      url: `${appUrl}/api/dl/${encodeURIComponent(tok)}`,
    };
  });

  const receiptTok = createSignedDownloadToken({
    transactionId: input.transactionId,
    trackId: input.tracks[0]?.id || 'receipt',
    kind: 'receipt',
  });
  const receiptUrl = `${appUrl}/api/dl/${encodeURIComponent(receiptTok)}`;

  if (!isSmtpConfigured()) {
    return {
      status: 'QUEUED_SMTP_NOT_CONFIGURED',
      downloadLinks,
      receiptUrl,
      errorMessage:
        'SMTP is not configured yet (set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS in .env to deliver live emails). Your direct download links and in-app library are unlocked now.',
    };
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });

    const from = process.env.SMTP_FROM?.trim() || `Lungobay Cameroon <${process.env.SMTP_USER!.trim()}>`;
    const tierLabel = input.licenseTier ? ` (${input.licenseTier.toUpperCase()} LICENSE)` : '';
    const linksHtml = downloadLinks
      .map(
        (item) =>
          `<li style="margin:8px 0;"><a href="${item.url}" style="color:#C8102E;font-weight:600;text-decoration:none;">Download "${item.title}" (Lossless Audio)</a></li>`
      )
      .join('');
    const linksText = downloadLinks.map((item) => `- ${item.title}: ${item.url}`).join('\n');

    await transporter.sendMail({
      from,
      to: input.toEmail,
      subject: `Your Lungobay Purchase: ${input.itemTitle}${tierLabel}`,
      text: [
        `Hi ${input.buyerName || 'Music Lover'},`,
        '',
        `Thank you for supporting ${input.artistName} on Lungobay!`,
        `Item: ${input.itemTitle}${tierLabel}`,
        `Amount Paid: ${input.amountXaf.toLocaleString('en-US')} XAF`,
        `Fapshi Ref: ${input.fapshiTransId || input.transactionId}`,
        '',
        'Your permanent download links (you can also stream and re-download anytime inside Lungobay -> Purchased Music):',
        linksText,
        '',
        `License / Receipt Certificate: ${receiptUrl}`,
        `Open Lungobay Library: ${appUrl}/?view=library`,
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">
          <div style="background:#0B0B0D;color:#ffffff;padding:16px 20px;border-radius:6px;">
            <strong style="font-size:18px;letter-spacing:-0.01em;">Lungobay Cameroon</strong>
            <span style="color:#C8102E;font-size:12px;margin-left:8px;">VERIFIED FAPSHI DELIVERY</span>
          </div>
          <h2 style="margin:20px 0 8px;color:#0B0B0D;">${input.itemTitle}${tierLabel}</h2>
          <p style="margin:0 0 16px;color:#4B5563;">by <strong>${input.artistName}</strong> · Paid <strong>${input.amountXaf.toLocaleString('en-US')} XAF</strong> (Ref: ${input.fapshiTransId || input.transactionId})</p>
          <p style="margin:0 0 8px;color:#0B0B0D;font-weight:600;">Direct Download Links:</p>
          <ul style="padding-left:18px;margin:0 0 16px;">${linksHtml}</ul>
          <p style="margin:0 0 20px;">
            <a href="${receiptUrl}" style="display:inline-block;background:#0B0B0D;color:#ffffff;padding:10px 16px;border-radius:6px;text-decoration:none;font-size:13px;">Download License / Receipt</a>
            <a href="${appUrl}/?view=library" style="display:inline-block;background:#C8102E;color:#ffffff;padding:10px 16px;border-radius:6px;text-decoration:none;font-size:13px;margin-left:8px;">Listen in Lungobay App</a>
          </p>
          <p style="font-size:12px;color:#6B7280;">Your tracks are permanently saved in your Lungobay library so you can listen anytime and re-download whenever you need.</p>
        </div>
      `,
    });

    return { status: 'SENT', downloadLinks, receiptUrl };
  } catch (err) {
    return {
      status: 'FAILED',
      downloadLinks,
      receiptUrl,
      errorMessage: err instanceof Error ? err.message : 'SMTP delivery error.',
    };
  }
}
