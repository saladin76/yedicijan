import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import {
  CardCryptoError,
  cardLast4,
  decryptCard,
  detectCardType,
  encryptCard,
} from "@/lib/card-crypto";

const CARD_STORAGE_UNAVAILABLE = { error: "Saved cards are temporarily unavailable" };

// GET /api/credit-cards — list user's saved cards (masked only, never PAN or CVC)
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const cards = await prisma.creditCard.findMany({
    where: { userId: session.user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  const masked = cards.map((c) => {
    // Prefer the stored masked last4 so listing does not need the encryption key.
    // Rows saved before cardLast4 existed are decrypted once; if that fails they show as "****".
    let last4 = c.cardLast4 ?? "****";
    if (!c.cardLast4) {
      try {
        last4 = cardLast4(decryptCard(c.cardNumber));
      } catch (err) {
        if (err instanceof CardCryptoError) console.warn("[credit-cards] unreadable card row", err.code);
      }
    }
    return {
      id: c.id,
      last4,
      cardType: c.cardType,
      expiryDate: c.expiryDate,
      cardholderName: c.cardholderName,
      isDefault: c.isDefault,
      nickname: c.nickname,
      createdAt: c.createdAt,
    };
  });

  return NextResponse.json({ cards: masked });
}

// POST /api/credit-cards — save a new card.
// The CVC is never accepted or stored. Any `cvc` field in the body is ignored and never read.
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json()) as {
    cardNumber?: string;
    expiryDate?: string;
    cardholderName?: string;
    nickname?: string;
    setAsDefault?: boolean;
  };

  const { cardNumber, expiryDate, cardholderName, nickname, setAsDefault } = body;

  if (!cardNumber || !expiryDate) {
    return NextResponse.json({ error: "cardNumber and expiryDate are required" }, { status: 400 });
  }

  const clean = cardNumber.replace(/\s/g, "");
  if (!/^\d{13,19}$/.test(clean)) {
    return NextResponse.json({ error: "Invalid card number" }, { status: 400 });
  }

  const cardType = detectCardType(clean);
  const last4 = cardLast4(clean);

  let encryptedNumber: string;
  try {
    encryptedNumber = encryptCard(clean);
  } catch (err) {
    // Fail closed: without a configured key we do not store the card. The error code is logged, never the card.
    console.error("[credit-cards] card encryption unavailable", err instanceof CardCryptoError ? err.code : "UNKNOWN");
    return NextResponse.json(CARD_STORAGE_UNAVAILABLE, { status: 503 });
  }

  // Duplicate check: same last 8 digits + expiry for this user.
  const last8 = clean.slice(-8);
  const existing = await prisma.creditCard.findFirst({
    where: { userId: session.user.id, expiryDate },
  });
  if (existing) {
    try {
      const existingPlain = decryptCard(existing.cardNumber);
      if (existingPlain.slice(-8) === last8) {
        return NextResponse.json({ card: { id: existing.id }, alreadySaved: true });
      }
    } catch {
      // Unreadable legacy row: cannot compare, so treat as not a duplicate.
    }
  }

  // If setAsDefault, unset all others first
  if (setAsDefault) {
    await prisma.creditCard.updateMany({
      where: { userId: session.user.id },
      data: { isDefault: false },
    });
  }

  // If this is the first card, make it default automatically
  const count = await prisma.creditCard.count({ where: { userId: session.user.id } });
  const isDefault = setAsDefault || count === 0;

  const card = await prisma.creditCard.create({
    data: {
      userId: session.user.id,
      cardNumber: encryptedNumber,
      cardLast4: last4,
      cardType,
      expiryDate,
      cardholderName: cardholderName?.trim() || null,
      nickname: nickname?.trim() || null,
      isDefault,
    },
  });

  return NextResponse.json({
    card: {
      id: card.id,
      last4,
      cardType: card.cardType,
      expiryDate: card.expiryDate,
      cardholderName: card.cardholderName,
      isDefault: card.isDefault,
      nickname: card.nickname,
    },
  });
}
