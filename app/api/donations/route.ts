import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { INITIAL_DONATION_STATUS } from "@/lib/payfor";
import { isValidLocale } from "@/lib/locales";
import { donationCampaignWhere, donationCategoryWhere, donationCountryWhere, donationLocaleWhere } from "@/lib/dashboard/donation-multi-filter";
import { getServerSession } from "next-auth";
import { authOptions } from "../auth/[...nextauth]/options";
import { resolveReferralId } from "@/lib/referral-server";
import { isRevenueDashboardUser } from "@/lib/dashboard/api-auth";
import { writeAuditLog, auditStreamForRole } from "@/lib/audit-log";
import {
  convertAmountInCurrencyToUsd,
  normalizeDonationCurrencyCode,
} from "@/lib/exchange/convert-amount-in-currency-to-usd";
import {
  countryCodeFromPhone,
  getDonorCountryCodeForSnapshot,
  normalizeDonorCountryCode,
} from "@/lib/donations/donor-country-code";
import { sanitizeDonationAttribution } from "@/lib/attribution/sanitize";
import { inferLocaleFromRequest } from "@/lib/preferred-lang";
import { resolveGuestDonor } from "@/lib/users/resolve-guest-donor";
import { istanbulDateKeysToUtcRange } from "@/lib/admin/istanbul-calendar";
import { donorAccountStatus } from "@/lib/dashboard/donor-account";
import { checkRequestAmounts, checkSharePurchase } from "@/lib/cart/parse";

// GET /api/donations - Get all donations (admin) or user's donations
export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const campaignId = searchParams.get("campaignId");
    const userId = searchParams.get("userId");
    const categoryId = searchParams.get("categoryId");
    const referralId = searchParams.get("referralId");
    const search = searchParams.get("search")?.trim();
    const startParam = searchParams.get("start"); // YYYY-MM-DD
    const endParam = searchParams.get("end"); // YYYY-MM-DD
    const sortBy = (searchParams.get("sortBy") || "date") as "date" | "amount";
    const sortOrder = (searchParams.get("sortOrder") || "desc") as "asc" | "desc";
    const page = parseInt(searchParams.get("page") || "1");
    const limit = Math.min(parseInt(searchParams.get("limit") || "10") || 10, 100);
    const skip = (page - 1) * limit;

    // Dashboard sends YYYY-MM-DD keys in the Istanbul calendar — interpret
    // both ends as Istanbul day boundaries so the donations list agrees with
    // the chart/stats (UTC midnight was clipping 3 hours off every day).
    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (startParam && endParam) {
      const r = istanbulDateKeysToUtcRange(startParam, endParam);
      dateFilter.gte = r.startDate;
      dateFilter.lte = r.endDate;
    } else if (startParam) {
      dateFilter.gte = istanbulDateKeysToUtcRange(startParam, startParam).startDate;
    } else if (endParam) {
      dateFilter.lte = istanbulDateKeysToUtcRange(endParam, endParam).endDate;
    }

    const isAdmin = isRevenueDashboardUser(session);
    const statusFilter = isAdmin ? searchParams.get("status") : null;
    const localeFilter = isAdmin ? searchParams.get("locale")?.trim() : null;
    const countryFilter = isAdmin ? searchParams.get("country")?.trim() : null;

    const baseWhere: Record<string, unknown> = {
      ...(campaignId && donationCampaignWhere(campaignId)),
      ...(userId && { donorId: userId }),
      ...(referralId && isAdmin && { referralId }),
      ...(!isAdmin && { donorId: session.user.id }),
      ...(Object.keys(dateFilter).length > 0 && { createdAt: dateFilter }),
      ...(statusFilter && ["PAID", "FAILED", "PENDING"].includes(statusFilter) && { status: statusFilter }),
    };
    const categoryScope = isAdmin ? donationCategoryWhere(categoryId) : null;
    if (categoryScope) {
      baseWhere.OR = categoryScope.OR;
    }

    // Free-text donor search (name OR email), admin-only. Kept OUT of `baseWhere`
    // and AND-composed below because `baseWhere.OR` is already taken by the
    // category filter — putting a second OR there would silently overwrite it.
    const searchWhere =
      search && isAdmin
        ? {
            donor: {
              is: {
                OR: [
                  { name: { contains: search, mode: "insensitive" as const } },
                  { email: { contains: search, mode: "insensitive" as const } },
                ],
              },
            },
          }
        : null;

    // One value gives the same condition as before; "a,b" means any of them (#282).
    const localeWhere = donationLocaleWhere(localeFilter);

    const countryWhere = donationCountryWhere(countryFilter);

    // Inline (no new import: sandboxed route tests load this file with a fixed import list). Must equal SOURCE_CHANNELS.
    const DONATION_SOURCE_CHANNELS: readonly string[] = ["facebook", "instagram", "whatsapp", "email", "google_ads", "google_search", "tiktok", "direct", "other", "unknown"];
    const sourceParams = (searchParams.get("source") ?? "").split(",").map((v) => v.trim()).filter((v) => DONATION_SOURCE_CHANNELS.includes(v));
    const sourceWhere = !isAdmin || sourceParams.length === 0 ? null
      : sourceParams.length === 1 ? { sourceChannel: sourceParams[0] } : { sourceChannel: { in: [...new Set(sourceParams)] } };
    // Payment gateway (stored metadata only). Inline for the same reason as above.
    const providerParams = [...new Set((searchParams.get("provider") ?? "").split(",").map((v) => v.trim()).filter((v) => ["ALBARAKA", "PAYFOR", "__unset"].includes(v)))];
    const providerOne = (v: string) => (v === "__unset" ? { OR: [{ provider: null }, { provider: "" }, { provider: { isSet: false } }] } : { provider: v });
    const providerWhere = !isAdmin || providerParams.length === 0 ? null
      : providerParams.length === 1 ? providerOne(providerParams[0]) : { OR: providerParams.map(providerOne) };
    const extraFilters = [searchWhere, localeWhere, countryWhere, sourceWhere, providerWhere].filter((w) => w != null);
    const where: Record<string, unknown> =
      extraFilters.length > 0 ? { AND: [baseWhere, ...extraFilters] } : baseWhere;

    const orderBy =
      sortBy === "amount"
        ? { amountUSD: sortOrder }
        : { createdAt: sortOrder };

    const total = await prisma.donation.count({ where });
    const donations = await prisma.donation.findMany({
      where,
      include: {
        // password and the account count only feed donorAccountStatus below; they are never sent.
        donor: { select: { id: true, name: true, email: true, image: true, password: true, _count: { select: { accounts: true } } } },
        items: { include: { campaign: { select: { id: true, title: true, images: true } } } },
        categoryItems: { include: { category: { select: { id: true, name: true } } } },
        comments: { orderBy: { createdAt: "desc" }, take: 1 },
        referral: { select: { id: true, code: true, name: true } },
      },
      orderBy,
      skip,
      take: limit,
    });

    const formattedDonations = donations.map((donation) => ({
      ...donation,
      type: donation.subscriptionId ? ("MONTHLY" as const) : ("ONE_TIME" as const),
      fees: donation.fees,
      teamSupport: donation.teamSupport,
      // Legacy rows can have paymentMethod unset in MongoDB even though every
      // current create path sets CARD or PAYPAL. Default to CARD on read so
      // table cells / receipts never render blank.
      paymentMethod: donation.paymentMethod ?? "CARD",
      donor: donation.donor
        ? { id: donation.donor.id, name: donation.donor.name, email: donation.donor.email, image: donation.donor.image, accountStatus: donorAccountStatus(donation.donor) }
        : donation.donor,
      campaigns: donation.items.map((item) => ({ id: item.campaign.id, title: item.campaign.title, images: item.campaign.images })),
      categories: (donation.categoryItems ?? []).map((ci) => ({ id: ci.category.id, name: ci.category.name })),
      referral: donation.referral ? { id: donation.referral.id, code: donation.referral.code, name: donation.referral.name } : null,
    }));
    return NextResponse.json({
      donations: formattedDonations,
      pagination: { total, pages: Math.ceil(total / limit), page, limit },
    });
  } catch (error) {
    console.error("Error fetching donations:", error);
    return NextResponse.json(
      { error: "Failed to fetch donations" },
      { status: 500 }
    );
  }
}

// POST /api/donations - Create a new donation
export async function POST(request: NextRequest) {
  // Emergency switch (/dashboard/security): while donations are paused, no new payment starts.
  // Lazy and fail-open: a problem reading the switch never stops a donation.
  const paused = await import("@/lib/site-security/emergency").then((m) => m.emergencyResponse(request)).catch(() => null);
  if (paused) return paused;
  try {
    const session = await getServerSession(authOptions);

    const body = await request.json();
    const forwardedFor = request.headers.get("x-forwarded-for");
    const clientIp =
      forwardedFor?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      undefined;
    const userAgent = request.headers.get("user-agent")?.slice(0, 500) || undefined;
    const attribution = sanitizeDonationAttribution({
      ...((body.attribution && typeof body.attribution === "object" && !Array.isArray(body.attribution)
        ? body.attribution
        : {}) as Record<string, unknown>),
      ...(userAgent ? { user_agent: userAgent } : {}),
      ...(clientIp ? { client_ip: clientIp } : {}),
    });

    const {
      items,
      categoryItems,
      currency,
      teamSupport = 0,
      coverFees = false,
      type = "ONE_TIME",
      paymentMethod,
      referralCode,
      note,
      referralId: bodyReferralId,
      locale: donationLocale,
      guest,
    } = body;

    const hasCampaignItems = items?.length > 0;
    const hasCategoryItems = categoryItems?.length > 0;

    // Validate: need at least one of items or categoryItems
    if ((!hasCampaignItems && !hasCategoryItems) || !currency || !paymentMethod) {
      return NextResponse.json(
        { error: "Items or categoryItems, currency, and payment method are required" },
        { status: 400 }
      );
    }
    if (type !== "ONE_TIME") {
      return NextResponse.json({ error: "Only one-time donations are supported." }, { status: 400 });
    }
    // Reject amounts the donor cannot pay (NaN, Infinity, zero, negative, >2 decimals) before any
    // donor row is created or any payment starts.
    const amountProblem = checkRequestAmounts({ items, categoryItems, teamSupport });
    if (amountProblem) {
      return NextResponse.json({ error: amountProblem.error, code: amountProblem.code }, { status: 400 });
    }

    // Donation guard (observe-only in this release). Loaded lazily and fail-open, so a guard
    // problem can never stop a donation or affect payment processing.
    const donationGuard = await import("@/lib/site-security/donation-guard")
      .then((m) => m.checkDonationGuard(request, { paymentMethod: String(paymentMethod), userId: session?.user?.id ?? null, email: session?.user?.email ?? guest?.email, phone: guest?.phone, deviceId: (attribution as Record<string, unknown> | undefined)?.session_id }))
      .catch(() => ({ response: null, keys: null }));
    if (donationGuard.response) return donationGuard.response;

    // Resolve donorId — authenticated user or guest upsert
    let donorId: string;
    let donorName: string | null = null;
    if (session?.user?.id) {
      donorId = session.user.id;
      donorName = session.user.name ?? null;
    } else if (guest) {
      const guestPhone = guest.phone?.trim() || undefined;
      const guestCountry =
        normalizeDonorCountryCode(guest.countryCode) ?? countryCodeFromPhone(guestPhone) ?? undefined;
      const resolved = await resolveGuestDonor(
        prisma,
        {
          firstName: guest.firstName,
          lastName: guest.lastName,
          email: guest.email,
          phone: guest.phone,
          countryCode: guestCountry ?? null,
          city: guest.city ?? null,
          region: guest.region ?? null,
        },
        { preferredLang: inferLocaleFromRequest(request, donationLocale) ?? null }
      );
      donorId = resolved.donorId;
      donorName = resolved.donorName;
    } else {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const donorCountrySnapshot =
      session?.user?.id
        ? (await getDonorCountryCodeForSnapshot(prisma, donorId)) ?? undefined
        : normalizeDonorCountryCode(guest?.countryCode) ??
          countryCodeFromPhone(guest?.phone) ??
          ((await getDonorCountryCodeForSnapshot(prisma, donorId)) ?? undefined);

    // Card payments are handled via PayFor 3D Secure redirect flow (we do not store PAN/CVV).

    // Calculate totals from both items and categoryItems
    const campaignTotal = hasCampaignItems ? items.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0) : 0;
    const categoryTotal = hasCategoryItems ? categoryItems.reduce((sum: number, item: { amount: number }) => sum + item.amount, 0) : 0;
    const totalAmount = campaignTotal + categoryTotal;
    const fees = (totalAmount + teamSupport) * 0.03;
    const finalTotalAmount = totalAmount + teamSupport + (coverFees ? fees : 0);

    const currencyNorm = normalizeDonationCurrencyCode(currency);
    let donationTotalUsd: number;
    try {
      donationTotalUsd = await convertAmountInCurrencyToUsd(finalTotalAmount, currencyNorm);
    } catch (e) {
      console.error("convertAmountInCurrencyToUsd (donation total):", e);
      return NextResponse.json(
        { error: "Exchange rate unavailable. Please try again in a moment." },
        { status: 503 }
      );
    }

    type CampaignItemIn = {
      campaignId: string;
      amount: number;
      amountUSD?: number;
      shareCount?: number;
    };
    type CategoryItemIn = { categoryId: string; amount: number; amountUSD?: number };

    let campaignItemsResolved: Array<{
      campaignId: string;
      amount: number;
      amountUSD: number;
      shareCount?: number;
    }> = [];
    let categoryItemsResolved: Array<{ categoryId: string; amount: number; amountUSD: number }> = [];

    try {
      if (hasCampaignItems) {
        campaignItemsResolved = await Promise.all(
          (items as CampaignItemIn[]).map(async (item) => ({
            campaignId: item.campaignId,
            amount: item.amount,
            amountUSD: await convertAmountInCurrencyToUsd(item.amount, currencyNorm),
            ...(item.shareCount != null && item.shareCount > 0
              ? { shareCount: Math.floor(item.shareCount) }
              : {}),
          }))
        );
      }
      if (hasCategoryItems) {
        categoryItemsResolved = await Promise.all(
          (categoryItems as CategoryItemIn[]).map(async (item) => ({
            categoryId: item.categoryId,
            amount: item.amount,
            amountUSD: await convertAmountInCurrencyToUsd(item.amount, currencyNorm),
          }))
        );
      }
    } catch (e) {
      console.error("convertAmountInCurrencyToUsd (line items):", e);
      return NextResponse.json(
        { error: "Exchange rate unavailable. Please try again in a moment." },
        { status: 503 }
      );
    }

    // Verify all campaigns exist and are active (if any)
    if (hasCampaignItems) {
      const campaignIds = items.map((item: { campaignId: string }) => item.campaignId);
      const campaigns = await prisma.campaign.findMany({
        where: { id: { in: campaignIds } },
      });
      if (campaigns.length !== items.length) {
        return NextResponse.json(
          { error: "One or more campaigns not found" },
          { status: 404 }
        );
      }
      if (campaigns.some((c) => !c.isActive)) {
        return NextResponse.json(
          { error: "One or more campaigns are not active" },
          { status: 400 }
        );
      }

      // A share line must cost exactly shareCount x the campaign's share price (server-computed).
      for (const line of campaignItemsResolved) {
        if (line.shareCount == null) continue;
        const c = campaigns.find((row) => row.id === line.campaignId);
        const problem = c
          ? checkSharePurchase({
              amount: line.amount,
              amountUSD: line.amountUSD,
              shareCount: line.shareCount,
              currency: currencyNorm,
              fundraisingMode: c.fundraisingMode,
              sharePriceUSD: c.sharePriceUSD,
              suggestedShareCounts: c.suggestedShareCounts,
            })
          : null;
        if (problem) {
          return NextResponse.json({ error: problem.error, code: problem.code }, { status: 400 });
        }
      }
    }

    // Verify all categories exist (if any)
    if (hasCategoryItems) {
      const categoryIds = categoryItems.map((item: { categoryId: string }) => item.categoryId);
      const categories = await prisma.category.findMany({
        where: { id: { in: categoryIds } },
      });
      if (categories.length !== categoryItems.length) {
        return NextResponse.json(
          { error: "One or more categories not found" },
          { status: 404 }
        );
      }
    }

    // Accept either referralId (MongoDB id) or referralCode (string code); validate and use one.
    let referralId: string | null = null;
    if (bodyReferralId && typeof bodyReferralId === "string" && bodyReferralId.trim()) {
      const ref = await prisma.referral.findUnique({
        where: { id: bodyReferralId.trim() },
        select: { id: true },
      });
      referralId = ref?.id ?? null;
    }
    if (referralId == null) {
      referralId = await resolveReferralId(referralCode);
    }

    const validLocale =
      donationLocale && isValidLocale(String(donationLocale).toLowerCase())
        ? String(donationLocale).toLowerCase()
        : null;

    // Create the Donation (transaction).
    const donation = await prisma.$transaction(async (tx) => {
      const d = await tx.donation.create({
        data: {
          amount: totalAmount,
          amountUSD: donationTotalUsd,
          teamSupport,
          coverFees,
          currency,
          fees: coverFees ? fees : 0,
          totalAmount: finalTotalAmount,
          status: INITIAL_DONATION_STATUS, // PENDING until the bank OK callback settles it to PAID
          locale: validLocale ?? undefined,
          attribution: attribution ?? undefined,
          donorCountryCode: donorCountrySnapshot,
          donorId,
          referralId: referralId ?? undefined,
          paymentMethod,
          cardDetails: null,
          // What the donor chose on the page (zakat: country and fields), for the team.
          ...(typeof note === "string" && note.trim() ? { comment: note.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 500) } : {}),
          items: hasCampaignItems
            ? {
                create: campaignItemsResolved.map((item) => ({
                  campaignId: item.campaignId,
                  amount: item.amount,
                  amountUSD: item.amountUSD,
                  ...(item.shareCount != null && item.shareCount > 0
                    ? { shareCount: item.shareCount }
                    : {}),
                })),
              }
            : undefined,
          categoryItems: hasCategoryItems
            ? {
                create: categoryItemsResolved.map((item) => ({
                  categoryId: item.categoryId,
                  amount: item.amount,
                  amountUSD: item.amountUSD,
                })),
              }
            : undefined,
        },
        include: {
          donor: { select: { name: true, email: true } },
          items: { include: { campaign: { select: { title: true } } } },
          categoryItems: { include: { category: { select: { name: true } } } },
        },
      });

      if (validLocale) {
        const donor = await tx.user.findUnique({
          where: { id: donorId },
          select: { preferredLang: true },
        });
        if (donor && donor.preferredLang == null) {
          await tx.user.update({
            where: { id: donorId },
            data: { preferredLang: validLocale },
          });
        }
      }

      return d;
    }, { timeout: 15000 });

    const actorRole = session?.user?.role ?? "DONOR";
    await writeAuditLog({
      actorId: donorId,
      actorName: donorName,
      actorRole,
      action: "DONATION_ONE_TIME_CHECKOUT_START",
      messageAr: `${donorName ?? "متبرع"} بدأ عملية دفع تبرع لمرة واحدة (≈ ${donationTotalUsd.toFixed(0)} USD)`,
      entityType: "Donation",
      entityId: donation.id,
      metadata: { amountUSD: donationTotalUsd, status: "PENDING", provider: "PAYFOR" },
      stream: auditStreamForRole(actorRole),
    });

    void import("@/lib/site-security/donation-guard").then((m) => m.recordDonationGuardAttempt(donationGuard, [donation.id])).catch(() => undefined);
    return NextResponse.json({
      success: true,
      donation,
    });
  } catch (error) {
    console.error("Error creating donation:", error);
    return NextResponse.json(
      { error: "Failed to create donation" },
      { status: 500 }
    );
  }
}