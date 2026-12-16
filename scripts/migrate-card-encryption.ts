/**
 * Migrates saved-card storage to the v2 format (AES-256-GCM, key-versioned, masked last4 column)
 * and removes every stored CVC/CVV.
 *
 * What it does (idempotent, safe to re-run):
 *  - CreditCard rows in the legacy CBC format are decrypted with CARD_LEGACY_ENCRYPTION_KEY and
 *    re-encrypted as v2. Without that env var they are left untouched and reported as unreadable.
 *  - v2 rows under an older key version are re-wrapped under the current key version.
 *  - v2 rows missing cardLast4 get it backfilled.
 *  - The legacy `cvc` bcrypt-hash field is unset on every CreditCard row.
 *  - The legacy `cardDetails.cvv` field is unset on Donation rows.
 *  - Donation.cardDetails.cardNumber (plaintext PAN, if any) is COUNTED ONLY. Removing it is an owner decision.
 *  - No rows are deleted. Logs contain counts and row ids only, never PAN or CVC.
 *
 * Requires CARD_ENCRYPTION_KEY (and CARD_ENCRYPTION_KEY_VERSION). Fails closed without it.
 *
 * Dry run (default, writes nothing):
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/migrate-card-encryption.ts
 * Apply:
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/migrate-card-encryption.ts --apply
 */
import { PrismaClient } from "@prisma/client";
import {
  CardCryptoError,
  cardCiphertextKeyVersion,
  cardLast4,
  currentCardKeyVersion,
  decryptCard,
  encryptCard,
  isCurrentCardCiphertext,
} from "../lib/card-crypto";

const APPLY = process.argv.includes("--apply");
const BATCH = 200;

const prisma = new PrismaClient();

type Counts = {
  scanned: number;
  alreadyCurrent: number;
  reencryptedLegacy: number;
  rewrappedOldKey: number;
  backfilledLast4: number;
  unreadable: number;
  unreadableIds: string[];
};

async function migrateCards(): Promise<Counts> {
  const counts: Counts = {
    scanned: 0,
    alreadyCurrent: 0,
    reencryptedLegacy: 0,
    rewrappedOldKey: 0,
    backfilledLast4: 0,
    unreadable: 0,
    unreadableIds: [],
  };
  const current = currentCardKeyVersion();
  let cursor: string | undefined;

  for (;;) {
    const rows = await prisma.creditCard.findMany({
      select: { id: true, cardNumber: true, cardLast4: true },
      orderBy: { id: "asc" },
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (rows.length === 0) break;
    cursor = rows[rows.length - 1].id;

    for (const row of rows) {
      counts.scanned++;
      const isV2 = isCurrentCardCiphertext(row.cardNumber);
      const keyVersion = cardCiphertextKeyVersion(row.cardNumber);

      if (isV2 && keyVersion === current && row.cardLast4) {
        counts.alreadyCurrent++;
        continue;
      }

      let pan: string;
      try {
        pan = decryptCard(row.cardNumber);
      } catch (err) {
        // Unreadable (legacy key not set, wrong key, or corrupt). Leave the row as it is.
        counts.unreadable++;
        counts.unreadableIds.push(row.id);
        console.warn(`[card-migration] unreadable row ${row.id}: ${err instanceof CardCryptoError ? err.code : "UNKNOWN"}`);
        continue;
      }

      const data: { cardNumber?: string; cardLast4?: string } = {};
      if (!isV2) {
        data.cardNumber = encryptCard(pan);
        data.cardLast4 = cardLast4(pan);
        counts.reencryptedLegacy++;
      } else if (keyVersion !== current) {
        data.cardNumber = encryptCard(pan);
        data.cardLast4 = cardLast4(pan);
        counts.rewrappedOldKey++;
      } else {
        data.cardLast4 = cardLast4(pan);
        counts.backfilledLast4++;
      }

      if (APPLY) {
        await prisma.creditCard.update({ where: { id: row.id }, data });
      }
    }
  }
  return counts;
}

/** Raw Mongo command: unset a field on every document that has it. Returns the matched count. */
async function unsetField(collection: string, field: string): Promise<number> {
  const query = { [field]: { $exists: true } };
  const counted = (await prisma.$runCommandRaw({ count: collection, query })) as { n?: number };
  const n = counted.n ?? 0;
  if (APPLY && n > 0) {
    await prisma.$runCommandRaw({
      update: collection,
      updates: [{ q: query, u: { $unset: { [field]: "" } }, multi: true }],
    });
  }
  return n;
}

async function countPlaintextDonationPans(): Promise<number> {
  const counted = (await prisma.$runCommandRaw({
    count: "Donation",
    query: { "cardDetails.cardNumber": { $exists: true, $ne: null } },
  })) as { n?: number };
  return counted.n ?? 0;
}

async function main(): Promise<void> {
  console.log(`[card-migration] mode: ${APPLY ? "APPLY" : "DRY RUN (no writes)"}`);
  // Fail closed: refuse to run without the current key configured.
  const version = currentCardKeyVersion();
  console.log(`[card-migration] current card key version: ${version}`);
  console.log(`[card-migration] legacy key configured: ${Boolean(process.env.CARD_LEGACY_ENCRYPTION_KEY?.trim())}`);

  const cards = await migrateCards();
  console.log("[card-migration] CreditCard:", {
    scanned: cards.scanned,
    alreadyCurrent: cards.alreadyCurrent,
    reencryptedLegacy: cards.reencryptedLegacy,
    rewrappedOldKey: cards.rewrappedOldKey,
    backfilledLast4: cards.backfilledLast4,
    unreadable: cards.unreadable,
  });
  if (cards.unreadableIds.length) {
    console.log("[card-migration] unreadable CreditCard ids (left unchanged, owner must decide):", cards.unreadableIds);
  }

  const cvcUnset = await unsetField("CreditCard", "cvc");
  console.log(`[card-migration] CreditCard.cvc ${APPLY ? "unset on" : "would be unset on"} ${cvcUnset} row(s)`);

  const cvvUnset = await unsetField("Donation", "cardDetails.cvv");
  console.log(`[card-migration] Donation.cardDetails.cvv ${APPLY ? "unset on" : "would be unset on"} ${cvvUnset} row(s)`);

  const plainPans = await countPlaintextDonationPans();
  console.log(`[card-migration] Donation.cardDetails.cardNumber (plaintext PAN) present on ${plainPans} row(s); NOT modified (owner decision)`);

  console.log(APPLY ? "[card-migration] done." : "[card-migration] dry run complete. Re-run with --apply to write.");
}

main()
  .catch((err) => {
    // Never print the error object for card errors beyond its code: it contains no secrets, but keep output minimal.
    if (err instanceof CardCryptoError) {
      console.error(`[card-migration] aborted: ${err.code}`);
    } else {
      console.error("[card-migration] aborted:", err instanceof Error ? err.message : "unknown error");
    }
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
