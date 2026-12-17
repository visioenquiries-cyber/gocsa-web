"use server";

import { createEmailProvider } from "@gocsa/platform";
import { getEnv, isProduction } from "@gocsa/env";

/** Where enquiries are routed. Overridable per-environment via ENQUIRY_INBOX. */
const DEFAULT_ENQUIRY_INBOX = "admin@gocsacc.org.au";

/** Shown whenever we cannot guarantee the enquiry reached GOCSA. */
const CALL_US_INSTEAD =
  "Sorry — we couldn't send your message just now. Please call us on (08) 7088 0500 or email admin@gocsacc.org.au and we'll help straight away.";

/** What the person typed, echoed back so a failed submit never empties the form. */
export interface EnquiryValues {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  enquiryType: string;
  preferredLanguage: string;
  message: string;
}

export interface EnquiryState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Present on every error, so the form can repopulate itself. */
  values?: EnquiryValues;
  /**
   * "validation" — the person needs to correct something.
   * "delivery"   — their enquiry was fine but we could not send it, so the form offers a
   *                way for them to send it themselves rather than leaving them stuck.
   */
  failure?: "validation" | "delivery";
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value: FormDataEntryValue | null): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Last line of defence: an enquiry we could not send is written to the server log in full,
 * under a single searchable marker, so it can still be found and answered by hand. Losing a
 * message from someone seeking aged care is the worst outcome here — worse than the enquiry
 * sitting in a log — so this runs on every failure path.
 */
function recordUndelivered(reason: string, inbox: string, body: string): void {
  console.error(
    `[enquiry:UNDELIVERED] ${reason}. Intended for ${inbox}. Full enquiry follows:\n${body}`,
  );
}

/**
 * Handle a contact enquiry. Validates server-side, then routes the message to the GOCSA
 * inbox via the EmailProvider abstraction (DEC-021); the adapter is chosen by env.
 *
 * In production the enquiry is only ever reported as received once an adapter that actually
 * delivers has accepted it. If the configured adapter only logs, the person is asked to phone
 * instead — a false confirmation would leave someone seeking aged care waiting for a reply
 * that was never coming. Outside production the console adapter keeps the form testable.
 */
export async function submitEnquiry(
  _prev: EnquiryState,
  formData: FormData,
): Promise<EnquiryState> {
  const firstName = clean(formData.get("firstName"));
  const lastName = clean(formData.get("lastName"));
  const email = clean(formData.get("email"));
  const phone = clean(formData.get("phone"));
  const enquiryType = clean(formData.get("enquiryType")) || "General";
  const message = clean(formData.get("message"));
  const preferredLanguage = clean(formData.get("preferredLanguage")) || "English";
  // Honeypot — bots fill hidden fields; humans don't.
  if (clean(formData.get("company"))) {
    return { status: "success", message: "Thank you — your enquiry has been received." };
  }

  // Echoed back on every failure path. Someone describing their mother's care needs must
  // never have to retype it because delivery failed at our end.
  const values: EnquiryValues = {
    firstName,
    lastName,
    email,
    phone,
    enquiryType,
    preferredLanguage,
    message,
  };

  const fieldErrors: Record<string, string> = {};
  if (!firstName) fieldErrors.firstName = "Please tell us your name.";
  if (!email) fieldErrors.email = "Please add an email address.";
  else if (!EMAIL_RE.test(email)) fieldErrors.email = "Please check this email address.";
  if (!phone) fieldErrors.phone = "Please add a phone number.";
  if (!message) fieldErrors.message = "Please add a short message.";

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fieldErrors,
      values,
      failure: "validation",
    };
  }

  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  const text = [
    `New enquiry from the GOCSA Community Care website`,
    ``,
    `Name: ${fullName}`,
    `Email: ${email}`,
    `Phone: ${phone}`,
    `Enquiry about: ${enquiryType}`,
    `Preferred language: ${preferredLanguage}`,
    ``,
    `Message:`,
    message,
  ].join("\n");

  const env = getEnv();
  const isGreek = preferredLanguage === "Greek";
  const inbox =
    (isGreek ? env.ENQUIRY_INBOX_EL : env.ENQUIRY_INBOX) ??
    env.ENQUIRY_INBOX ??
    DEFAULT_ENQUIRY_INBOX;

  try {
    const emailProvider = createEmailProvider(env);

    // Never tell someone their enquiry was received when the configured adapter only logs.
    // Someone asking for aged care must not be left waiting for a reply that can't come.
    if (!emailProvider.delivers) {
      if (isProduction(env)) {
        recordUndelivered(`provider "${emailProvider.name}" cannot deliver`, inbox, text);
        return { status: "error", message: CALL_US_INSTEAD, values, failure: "delivery" };
      }
      // Non-production: log it so the form stays testable locally.
      console.warn("[enquiry] Non-production environment — logging instead of sending.");
    }

    await emailProvider.send({
      to: inbox,
      replyTo: email,
      subject: `Website enquiry — ${enquiryType} — ${fullName}`,
      text,
      locale: isGreek ? "el" : "en",
    });
  } catch (err) {
    recordUndelivered(`send failed: ${err instanceof Error ? err.message : String(err)}`, inbox, text);
    return { status: "error", message: CALL_US_INSTEAD, values, failure: "delivery" };
  }

  return {
    status: "success",
    message: "Thank you — your enquiry has been received. Our team will be in touch soon.",
  };
}
