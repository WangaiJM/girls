// Tells Safaricom where to send payments made to the paybill (C2B), so they are recorded
// automatically. Run once for the paybill in MPESA_SHORTCODE, after the API is on HTTPS, and
// again whenever MPESA_CALLBACK_URL or MPESA_CALLBACK_SECRET changes.
//
//   npm run mpesa:register
//
// In production Safaricom lets each paybill register only once; changing the address later
// needs a request to Safaricom (apisupport@safaricom.co.ke).
import { mpesaMode } from "../src/config/env.js";
import { callbackUrl, registerC2bUrls } from "../src/modules/mpesa/daraja.js";

if (mpesaMode !== "sandbox" && mpesaMode !== "production") {
  console.error(`MPESA_ENV is "${mpesaMode}". Set it to sandbox or production (with the keys) first.`);
  process.exit(1);
}

// The secret is part of the address, so print only where it goes, not the address itself.
console.log(`Registering the ${mpesaMode} paybill's confirmation address at ${callbackUrl("c2b/confirm").split("/api/")[0]} ...`);
const { ok, status, data } = await registerC2bUrls();
if (ok && String(data.ResponseCode ?? "") === "0") {
  console.log("Done:", data.ResponseDescription ?? "registered");
} else {
  console.error(`Safaricom refused (HTTP ${status}):`, data.errorMessage ?? data.ResponseDescription ?? data);
  process.exit(1);
}
