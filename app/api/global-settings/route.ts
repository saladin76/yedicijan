import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import {
  parseSuggestedTeamSupport,
  validateSuggestedTeamSupportBody,
} from "@/lib/campaign/suggested-team-support";
import { Prisma } from "@prisma/client";
import { albarakaConfig, isAlbarakaConfigured } from "@/lib/albaraka";
import { parseCartUpsell, validateCartUpsellBody } from "@/lib/minbar/cart-upsell";

/** Fetch the single GlobalSettings record, creating an empty one on first read. */
async function getOrCreateSettings() {
  const existing = await prisma.globalSettings.findFirst({
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;
  return prisma.globalSettings.create({ data: {} });
}

/** Public GET — exposes only the donation-flow defaults clients need. */
export async function GET() {
  try {
    const settings = await prisma.globalSettings.findFirst({
      orderBy: { createdAt: "asc" },
      select: { suggestedTeamSupport: true, teamSupportEnabled: true, cartUpsell: true, payforEnabled: true },
    });
    const albaraka = albarakaConfig();
    return NextResponse.json({
      suggestedTeamSupport: parseSuggestedTeamSupport(settings?.suggestedTeamSupport),
      // Basket settings saved by /dashboard/cart-settings (port 3, Minber): the "support the team" step
      // (default on before any record exists) and the cross-sell campaigns. Read by the dashboard only;
      // Yedicihan's checkout is unchanged.
      teamSupportEnabled: settings?.teamSupportEnabled ?? true,
      cartUpsell: parseCartUpsell(settings?.cartUpsell),
      // Default true — first read before any record exists must still let
      // PayFor remain available for non-TRY donors.
      payforEnabled: settings?.payforEnabled ?? true,
      // Neither flag is a secret; the checkout dialogs need them to decide whether
      // to render our own card form (Albaraka signs the card fields into the MAC,
      // so with the bank's hosted page turned on we must not collect them).
      albarakaUseOOS: albaraka.useOOS,
      albarakaConfigured: isAlbarakaConfigured(albaraka),
    });
  } catch (e) {
    console.error("Error fetching global settings:", e);
    return NextResponse.json(
      { error: "Failed to fetch global settings" },
      { status: 500 }
    );
  }
}

/**
 * PUT — partial update. Each field has its own permission requirement:
 *   - suggestedTeamSupport → `campaigns` perm
 *   - payforEnabled       → `generalSettings` perm
 * A single request mixing them must satisfy every matching check.
 */
export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    const body = (await request.json().catch(() => null)) as
      | Record<string, unknown>
      | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    if (body.suggestedTeamSupport !== undefined || body.cartUpsell !== undefined || body.teamSupportEnabled !== undefined) {
      const denied = requireAdminOrDashboardPermission(session, "campaigns");
      if (denied) return denied;
    }
    if (body.payforEnabled !== undefined) {
      const denied = requireAdminOrDashboardPermission(session, "generalSettings");
      if (denied) return denied;
    }

    const updateData: Prisma.GlobalSettingsUpdateInput = {};

    if (body.suggestedTeamSupport !== undefined) {
      try {
        if (body.suggestedTeamSupport === null) {
          updateData.suggestedTeamSupport = Prisma.JsonNull;
        } else {
          const v = validateSuggestedTeamSupportBody(body.suggestedTeamSupport);
          if (v) {
            updateData.suggestedTeamSupport = v as unknown as Prisma.InputJsonValue;
          }
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Invalid suggestedTeamSupport";
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    if (body.teamSupportEnabled !== undefined) {
      if (typeof body.teamSupportEnabled !== "boolean") {
        return NextResponse.json({ error: "teamSupportEnabled must be a boolean" }, { status: 400 });
      }
      updateData.teamSupportEnabled = body.teamSupportEnabled;
    }

    if (body.cartUpsell !== undefined) {
      try {
        updateData.cartUpsell =
          body.cartUpsell === null ? Prisma.JsonNull : (validateCartUpsellBody(body.cartUpsell) as unknown as Prisma.InputJsonValue);
      } catch (e) {
        return NextResponse.json({ error: e instanceof Error ? e.message : "Invalid cartUpsell" }, { status: 400 });
      }
    }

    if (body.payforEnabled !== undefined) {
      if (typeof body.payforEnabled !== "boolean") {
        return NextResponse.json(
          { error: "payforEnabled must be a boolean" },
          { status: 400 }
        );
      }
      updateData.payforEnabled = body.payforEnabled;
    }

    // Turning PayFor off sends every one-time donation to Albaraka, so refuse it
    // when Albaraka can't sign anything — that would leave no working rail at all.
    if (body.payforEnabled === false && !isAlbarakaConfigured()) {
      return NextResponse.json(
        {
          error:
            "Cannot disable PayFor: Albaraka is not configured on the server (ALBARAKA_ENC_KEY is missing), so one-time donations would have no gateway.",
        },
        { status: 400 }
      );
    }

    const existing = await getOrCreateSettings();
    const saved = await prisma.globalSettings.update({
      where: { id: existing.id },
      data: updateData,
      select: { suggestedTeamSupport: true, teamSupportEnabled: true, cartUpsell: true, payforEnabled: true },
    });

    return NextResponse.json({
      suggestedTeamSupport: parseSuggestedTeamSupport(saved.suggestedTeamSupport),
      teamSupportEnabled: saved.teamSupportEnabled ?? true,
      cartUpsell: parseCartUpsell(saved.cartUpsell),
      payforEnabled: saved.payforEnabled,
    });
  } catch (e) {
    console.error("Error updating global settings:", e);
    return NextResponse.json(
      { error: "Failed to update global settings" },
      { status: 500 }
    );
  }
}
