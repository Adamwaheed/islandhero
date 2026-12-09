/**
 * Check your MessageOwl setup:
 *   npm run sms:check                 → balance + sender IDs
 *   npm run sms:check -- 7771234      → also sends a test SMS to that number
 *   npm run sms:check -- 7771234 otp  → also sends a test OTP (then: npm run sms:check -- 7771234 verify 123456)
 */
import "dotenv/config";
import { owlBalance, owlSendOtp, owlSendSms, owlSenderIds, owlVerifyOtp } from "../src/lib/msgowl";
import { normalizePhone } from "../src/lib/util";

async function main() {
  const [num, mode, code] = process.argv.slice(2);
  console.log("Balance:", await owlBalance());
  console.log("Sender IDs:", JSON.stringify(await owlSenderIds(), null, 2));
  if (!num) return;
  const phone = normalizePhone(num);
  if (!phone) throw new Error("Give a 7-digit Maldivian number.");
  if (mode === "otp") console.log("OTP sent:", await owlSendOtp(phone));
  else if (mode === "verify") console.log("Code correct:", await owlVerifyOtp(phone, code || ""));
  else console.log("SMS sent:", await owlSendSms(phone, "IslandHero test message: your MessageOwl setup works."));
}
main().catch((e) => {
  console.error("Failed:", e.message || e);
  process.exit(1);
});
