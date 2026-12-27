/**
 * Promotional SMS Provider Service (TextBee)
 * Isolated in one file so the provider can be swapped easily later.
 *
 * TextBee API:
 *   POST https://api.textbee.dev/api/v1/gateway/send-sms
 *   Header: x-api-key: <TEXTBEE_API_KEY>
 *   Body: { "recipients": ["+91..."], "message": "..." }
 *
 * SMS_MODE=test (default) logs messages without sending real SMS.
 * SMS_MODE=live sends via TextBee in batches (max 50 recipients per batch).
 */

const TEXTBEE_ENDPOINT = 'https://api.textbee.dev/api/v1/gateway/send-sms';
const MAX_BATCH_SIZE = 50;

/**
 * Normalize an Indian mobile number to +91XXXXXXXXXX format.
 * Returns null if invalid.
 */
export const normalizeToPlus91 = (phone) => {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  let tenDigits = null;
  if (digits.length === 10) {
    tenDigits = digits;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    tenDigits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    tenDigits = digits.slice(1);
  }
  if (!tenDigits || !/^[6-9]\d{9}$/.test(tenDigits)) {
    return null;
  }
  return `+91${tenDigits}`;
};

/**
 * Normalize and deduplicate a list of phone numbers.
 */
export const normalizeAndDeduplicatePhones = (phones = []) => {
  const seen = new Set();
  for (const p of phones) {
    const normalized = normalizeToPlus91(p);
    if (normalized) {
      seen.add(normalized);
    }
  }
  return Array.from(seen);
};

/**
 * Send promotional SMS via TextBee (or simulate in test mode).
 * @param {{ recipients: string[], message: string }}
 */
export const sendPromotionalSmsBatch = async ({ recipients, message }) => {
  const mode = (process.env.SMS_MODE || 'test').toLowerCase() === 'live' ? 'live' : 'test';
  const normalizedRecipients = normalizeAndDeduplicatePhones(recipients);

  if (normalizedRecipients.length === 0) {
    return {
      mode,
      status: 'failed',
      recipientCount: 0,
      providerResponse: { message: 'No valid +91 recipient numbers.' }
    };
  }

  if (mode === 'test') {
    console.log('\n=== [SMS_MODE=test] PROMOTIONAL SMS SIMULATION ===');
    console.log(`Recipients (${normalizedRecipients.length}):`, normalizedRecipients.join(', '));
    console.log(`Message: ${message}`);
    console.log('===================================================\n');

    return {
      mode: 'test',
      status: 'simulated (test mode)',
      recipientCount: normalizedRecipients.length,
      providerResponse: { simulated: true, recipients: normalizedRecipients }
    };
  }

  const apiKey = process.env.TEXTBEE_API_KEY?.trim();
  if (!apiKey) {
    return {
      mode: 'live',
      status: 'failed',
      recipientCount: normalizedRecipients.length,
      providerResponse: { message: 'TEXTBEE_API_KEY is not configured.' }
    };
  }

  // Respect batch limits by chunking into batches of MAX_BATCH_SIZE (50)
  const batchResults = [];
  let anySuccess = false;
  let anyFailure = false;

  for (let i = 0; i < normalizedRecipients.length; i += MAX_BATCH_SIZE) {
    const batch = normalizedRecipients.slice(i, i + MAX_BATCH_SIZE);
    try {
      const response = await fetch(TEXTBEE_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey
        },
        body: JSON.stringify({
          recipients: batch,
          message
        })
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        anySuccess = true;
      } else {
        anyFailure = true;
      }
      batchResults.push({ status: response.status, ok: response.ok, data });
    } catch (err) {
      anyFailure = true;
      batchResults.push({ ok: false, error: err.message });
    }
  }

  let status = 'failed';
  if (anySuccess && !anyFailure) {
    status = 'accepted by gateway';
  } else if (anySuccess && anyFailure) {
    status = 'partial';
  }

  return {
    mode: 'live',
    status,
    recipientCount: normalizedRecipients.length,
    providerResponse: batchResults
  };
};
