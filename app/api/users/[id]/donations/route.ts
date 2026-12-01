import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from '../../../auth/[...nextauth]/options';
import { userCanViewUserProfilesInDashboard } from '@/lib/dashboard/permissions';
import { donationRowUsdApprox } from '@/lib/dashboard/donation-usd-revenue';

/**
 * GET /api/users/[id]/donations (ported from Minber al-Aqsa)
 *
 * Every donation row of one donor (successful, unconfirmed and failed) for the
 * table in the dashboard user-profile dialog. Each row carries its outcome so the
 * table can tell them apart; `totals` covers successful rows only (PAID + paidAt,
 * the same rule as PAID_DONATION_FILTER), so it matches the dialog's «الإجمالي».
 *
 * Yedicihan: read only; no recurring plans (no subscription section) and no refund/void
 * ledger (Minber's bank-operations engine is payment code and is not ported).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const canViewOthers =
      session.user.role === 'ADMIN' || userCanViewUserProfilesInDashboard(session.user);
    if (!canViewOthers && session.user.id !== id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    if (!/^[a-f0-9]{24}$/i.test(id)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const donations = await prisma.donation.findMany({
      where: { donorId: id },
      select: {
        id: true,
        amount: true,
        amountUSD: true,
        totalAmount: true,
        currency: true,
        status: true,
        paidAt: true,
        createdAt: true,
        paymentMethod: true,
        items: { select: { campaign: { select: { id: true, title: true } } } },
        categoryItems: { select: { category: { select: { id: true, name: true } } } },
        referral: { select: { id: true, code: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const rows = donations.map((d) => {
      const outcome =
        d.status === 'FAILED' ? 'FAILED' : d.status === 'PAID' && d.paidAt != null ? 'SUCCESS' : 'PENDING';
      return {
        id: d.id,
        outcome,
        amount: d.totalAmount ?? d.amount,
        amountUSD: donationRowUsdApprox(d),
        currency: d.currency,
        paymentMethod: d.paymentMethod ?? null,
        createdAt: d.createdAt,
        paidAt: d.paidAt,
        campaigns: d.items.map((i) => i.campaign),
        categories: d.categoryItems.map((i) => i.category),
        referral: d.referral,
      };
    });

    const successful = rows.filter((r) => r.outcome === 'SUCCESS');
    return NextResponse.json({
      rows,
      totals: {
        count: rows.length,
        successCount: successful.length,
        successAmountUSD: Number(successful.reduce((t, r) => t + r.amountUSD, 0).toFixed(2)),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error('Error fetching user donations:', error);
    return NextResponse.json({ error: 'Failed to fetch donations' }, { status: 500 });
  }
}
