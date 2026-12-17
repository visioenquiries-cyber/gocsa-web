import { NextResponse } from "next/server";
import { getEnv } from "@gocsa/env";
import { createEmailProvider } from "@gocsa/platform";

export const dynamic = "force-dynamic";

/**
 * Liveness/readiness — reports environment identity without leaking secrets.
 *
 * It also reports whether website enquiries can actually be delivered. That capability was
 * once silently absent: the form thanked people while sending nothing, and the only way to
 * notice was to submit the form and read the reply. Surfacing it here makes the failure
 * checkable at a glance, and the non-ok status lets an uptime monitor catch it unprompted.
 */
export function GET() {
  const env = getEnv();

  let enquiryDelivery: { ok: boolean; provider: string; detail?: string };
  try {
    const provider = createEmailProvider(env);
    enquiryDelivery = provider.delivers
      ? { ok: true, provider: provider.name }
      : {
          ok: false,
          provider: provider.name,
          detail: "Provider cannot deliver. Set EMAIL_PROVIDER_API_KEY — enquiries are NOT being emailed.",
        };
  } catch (err) {
    enquiryDelivery = {
      ok: false,
      provider: "unavailable",
      detail: err instanceof Error ? err.message : String(err),
    };
  }

  const status = enquiryDelivery.ok ? "ok" : "degraded";

  return NextResponse.json(
    {
      status,
      appEnv: env.APP_ENV,
      brand: env.NEXT_PUBLIC_BRAND,
      site: env.NEXT_PUBLIC_SITE_ID,
      checks: { enquiryDelivery },
    },
    { status: enquiryDelivery.ok ? 200 : 503 },
  );
}
