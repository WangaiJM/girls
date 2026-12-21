// Calls to Safaricom's Daraja API: STK Push (the PIN prompt), checking a prompt's result, and
// registering the paybill's confirmation address. Only used in "sandbox" and "production" mode;
// "simulate" never calls Safaricom.
import { env, mpesaMode } from "../../config/env.js";
import { ApiError } from "../../utils/ApiError.js";

const baseUrl = () => (mpesaMode === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke");

// Where Safaricom posts results. The secret in the path keeps others from posting fake payments.
// (Safaricom refuses addresses containing words like "mpesa", hence "payhooks".)
export function callbackUrl(path: "stk" | "c2b/confirm" | "c2b/validate") {
  return `${env.MPESA_CALLBACK_URL.replace(/\/+$/, "")}/api/payhooks/${env.MPESA_CALLBACK_SECRET}/${path}`;
}

// Kenyan time as "YYYYMMDDHHmmss", the format Daraja wants. Kenya is UTC+3 all year.
export function darajaTimestamp(date = new Date()) {
  return new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString().replace(/\D/g, "").slice(0, 14);
}

// An access token lasts an hour; reuse it until a minute before it runs out.
let cachedToken: { value: string; expiresAt: number } | null = null;

async function accessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;

  const credentials = Buffer.from(`${env.MPESA_CONSUMER_KEY}:${env.MPESA_CONSUMER_SECRET}`).toString("base64");
  const response = await fetch(`${baseUrl()}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` },
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const data = (await response?.json().catch(() => null)) as { access_token?: string; expires_in?: string } | null;
  if (!response?.ok || !data?.access_token) {
    console.error("M-Pesa: could not get an access token", response?.status, data);
    throw new ApiError(502, "M-Pesa is not responding right now. Please try again in a few minutes.");
  }

  cachedToken = { value: data.access_token, expiresAt: Date.now() + (Number(data.expires_in) || 3599) * 1000 - 60_000 };
  return cachedToken.value;
}

// Posts to Daraja. Returns the parsed reply (also for error replies, which have errorCode/errorMessage).
async function darajaPost(path: string, body: Record<string, unknown>) {
  const token = await accessToken();
  const response = await fetch(`${baseUrl()}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  }).catch(() => null);
  if (!response) throw new ApiError(502, "M-Pesa is not responding right now. Please try again in a few minutes.");
  const data = ((await response.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  return { ok: response.ok, status: response.status, data };
}

function stkPassword(timestamp: string) {
  return Buffer.from(`${env.MPESA_SHORTCODE}${env.MPESA_PASSKEY}${timestamp}`).toString("base64");
}

// Sends the PIN prompt to a phone. Throws a friendly ApiError if Safaricom refuses.
export async function sendStkPush(data: { phone: string; amount: number; accountRef: string }) {
  const timestamp = darajaTimestamp();
  const { ok, status, data: reply } = await darajaPost("/mpesa/stkpush/v1/processrequest", {
    BusinessShortCode: env.MPESA_SHORTCODE,
    Password: stkPassword(timestamp),
    Timestamp: timestamp,
    TransactionType: "CustomerPayBillOnline",
    Amount: data.amount,
    PartyA: data.phone,
    PartyB: env.MPESA_SHORTCODE,
    PhoneNumber: data.phone,
    CallBackURL: callbackUrl("stk"),
    AccountReference: data.accountRef.slice(0, 12), // Daraja allows 12 characters
    TransactionDesc: "School fees",
  });

  if (!ok || reply.ResponseCode !== "0" || typeof reply.CheckoutRequestID !== "string") {
    console.error("M-Pesa: STK Push refused", status, reply);
    const reason = typeof reply.errorMessage === "string" ? ` (${reply.errorMessage})` : "";
    throw new ApiError(502, `M-Pesa could not send the prompt${reason}. Check the phone number and try again.`);
  }
  return {
    checkoutRequestId: reply.CheckoutRequestID,
    merchantRequestId: typeof reply.MerchantRequestID === "string" ? reply.MerchantRequestID : undefined,
  };
}

// Asks Safaricom how a prompt ended. "pending" while the parent hasn't answered yet (or when
// Safaricom can't say right now; we ask again later). The reply has no M-Pesa code: that only
// comes in the result Safaricom posts to us.
export async function queryStkPush(checkoutRequestId: string) {
  const timestamp = darajaTimestamp();
  const { data: reply } = await darajaPost("/mpesa/stkpushquery/v1/query", {
    BusinessShortCode: env.MPESA_SHORTCODE,
    Password: stkPassword(timestamp),
    Timestamp: timestamp,
    CheckoutRequestID: checkoutRequestId,
  });

  if (reply.ResultCode !== undefined && reply.ResultCode !== null && reply.ResultCode !== "") {
    return {
      state: "done" as const,
      resultCode: Number(reply.ResultCode),
      resultDesc: String(reply.ResultDesc ?? ""),
    };
  }
  // "500.001.1001: The transaction is being processed" is the usual reply while waiting.
  if (reply.errorCode !== "500.001.1001") console.error("M-Pesa: prompt check gave no result", reply);
  return { state: "pending" as const };
}

// Tells Safaricom where to send paybill payments. Run once per paybill (scripts/mpesa-register-urls.ts).
export async function registerC2bUrls() {
  return darajaPost("/mpesa/c2b/v2/registerurl", {
    ShortCode: env.MPESA_SHORTCODE,
    // "Completed": if our validation address can't be reached, Safaricom accepts the payment anyway.
    ResponseType: "Completed",
    ConfirmationURL: callbackUrl("c2b/confirm"),
    ValidationURL: callbackUrl("c2b/validate"),
  });
}
