"use client";

import { useActionState } from "react";
import { Button, Input, RadioGroup, Textarea, buttonVariants, cn } from "@gocsa/ui";
import { submitEnquiry, type EnquiryState, type EnquiryValues } from "./actions";

const initialState: EnquiryState = { status: "idle" };

const ENQUIRY_INBOX = "admin@gocsacc.org.au";

/**
 * Builds a pre-filled message in the person's own email app. This is the last line of
 * defence: if our server cannot send the enquiry, they can still send it themselves in one
 * tap, with everything they typed already in it, and nothing of ours has to be working.
 */
function mailtoHref(v: EnquiryValues): string {
  const name = [v.firstName, v.lastName].filter(Boolean).join(" ");
  const body = [
    `Name: ${name}`,
    `Email: ${v.email}`,
    `Phone: ${v.phone}`,
    `Enquiry about: ${v.enquiryType}`,
    `Preferred language: ${v.preferredLanguage}`,
    "",
    v.message,
  ].join("\n");
  const params = new URLSearchParams({
    subject: `Website enquiry — ${v.enquiryType}${name ? ` — ${name}` : ""}`,
    body,
  });
  // URLSearchParams encodes spaces as "+", which mail clients show literally in the body.
  return `mailto:${ENQUIRY_INBOX}?${params.toString().replace(/\+/g, "%20")}`;
}

export function ContactForm() {
  const [state, formAction, pending] = useActionState(submitEnquiry, initialState);

  // React resets an uncontrolled form once the action completes, restoring each field to its
  // defaultValue. Feeding the submitted values back in means a failed send repopulates the
  // form instead of wiping it — nobody has to retype their enquiry because our email failed.
  const v = state.values;

  if (state.status === "success") {
    return (
      <div className="rounded-xl border-l-strong border-accent bg-surface-raised p-6 shadow-1 md:p-8">
        <p className="font-display text-lg font-semibold text-ink">Thank you</p>
        <p className="mt-2 font-body text-ink-muted">{state.message}</p>
        <p className="mt-4 font-body text-sm text-ink-muted">
          Prefer to talk now? Call us on{" "}
          <a href="tel:+61870880500" className="font-semibold text-primary hover:underline">
            (08) 7088 0500
          </a>
          .
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-5" noValidate>
      {state.status === "error" && state.failure === "delivery" && v ? (
        <div role="alert" className="rounded-md bg-error-surface px-4 py-4">
          <p className="font-body text-sm text-error">{state.message}</p>
          <p className="mt-2 font-body text-sm text-error">
            Your details are still filled in below — nothing has been lost. You can also send
            this enquiry straight from your own email app:
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <a href={mailtoHref(v)} className={cn(buttonVariants({ variant: "primary" }))}>
              Send using my email app
            </a>
            <a href="tel:+61870880500" className={cn(buttonVariants({ variant: "secondary" }))}>
              Call (08) 7088 0500
            </a>
          </div>
        </div>
      ) : state.status === "error" && state.message ? (
        <p role="alert" className="rounded-md bg-error-surface px-4 py-3 font-body text-sm text-error">
          {state.message}
        </p>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="First name" name="firstName" autoComplete="given-name" required defaultValue={v?.firstName} error={state.fieldErrors?.firstName} />
        <Input label="Last name" name="lastName" autoComplete="family-name" defaultValue={v?.lastName} />
      </div>
      <Input label="Email" name="email" type="email" autoComplete="email" required defaultValue={v?.email} error={state.fieldErrors?.email} />
      <Input label="Phone" name="phone" type="tel" autoComplete="tel" required defaultValue={v?.phone} error={state.fieldErrors?.phone} />

      <RadioGroup
        // Keyed so a repopulating value remounts the group: RadioGroup is uncontrolled, and
        // an uncontrolled component ignores a defaultValue that changes after it mounted.
        key={`enquiryType-${v?.enquiryType ?? "default"}`}
        legend="What is your enquiry about?"
        name="enquiryType"
        defaultValue={v?.enquiryType ?? "Support at Home"}
        options={[
          { value: "Support at Home", label: "Support at Home" },
          { value: "CHSP", label: "CHSP" },
          { value: "Private Care", label: "Private care" },
          { value: "Other", label: "Other" },
        ]}
      />

      <RadioGroup
        key={`preferredLanguage-${v?.preferredLanguage ?? "default"}`}
        legend="Preferred language"
        name="preferredLanguage"
        defaultValue={v?.preferredLanguage ?? "English"}
        options={[
          { value: "English", label: "English" },
          { value: "Greek", label: "Greek" },
        ]}
      />

      <Textarea
        label="Your message"
        name="message"
        rows={5}
        required
        defaultValue={v?.message}
        description="Tell us a little about what you need — for yourself or someone you love."
        error={state.fieldErrors?.message}
      />

      {/* Honeypot — hidden from people, catches bots. */}
      <input
        type="text"
        name="company"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="absolute left-[-9999px] h-0 w-0 opacity-0"
      />

      <div>
        <Button type="submit" variant="accent" size="lg" isLoading={pending}>
          Send enquiry
        </Button>
        <p className="mt-3 font-body text-sm text-ink-muted">
          We'll only use your details to respond to your enquiry.
        </p>
      </div>
    </form>
  );
}
