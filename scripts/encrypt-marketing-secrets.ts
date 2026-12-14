/**
 * Re-encrypt plaintext marketing platform secrets (MarketingPlatformConnection).
 *
 * Dry run by default: prints counts per field and row ids only. It never prints a secret value.
 *   npx tsx scripts/encrypt-marketing-secrets.ts
 *
 * Writes encrypted values only with --apply. Requires MARKETING_SECRET_KEY (fail closed).
 *   MARKETING_SECRET_KEY=... npx tsx scripts/encrypt-marketing-secrets.ts --apply
 *
 * Idempotent: values already starting with "v1:" are skipped. Nothing is deleted.
 * Run the dry run first and keep a database backup before --apply.
 */
import { prisma } from "../lib/prisma";
import { encryptSecretValue, isEncryptedSecret, SECRET_FIELDS, type SecretFieldName } from "../lib/marketing/secrets";

const apply = process.argv.includes("--apply");

async function main(): Promise<void> {
  if (apply && !process.env.MARKETING_SECRET_KEY?.trim()) {
    console.error("MARKETING_SECRET_KEY is not set. Refusing to --apply.");
    process.exitCode = 1;
    return;
  }

  const select = {
    id: true,
    accessToken: true,
    refreshToken: true,
    authToken: true,
    appSecret: true,
    clientSecret: true,
    developerToken: true,
    apiSecret: true,
  } as const;

  const rows = await prisma.marketingPlatformConnection.findMany({ select });
  const countsByField: Record<SecretFieldName, number> = Object.fromEntries(SECRET_FIELDS.map((f) => [f, 0])) as Record<SecretFieldName, number>;
  const pendingRows: { id: string; fields: SecretFieldName[] }[] = [];

  for (const row of rows) {
    const fields: SecretFieldName[] = [];
    for (const f of SECRET_FIELDS) {
      const value = row[f];
      if (typeof value === "string" && value.trim() !== "" && !isEncryptedSecret(value)) {
        fields.push(f);
        countsByField[f] += 1;
      }
    }
    if (fields.length) pendingRows.push({ id: row.id, fields });
  }

  const total = Object.values(countsByField).reduce((a, b) => a + b, 0);
  console.log(`${apply ? "APPLY" : "DRY RUN"}: ${rows.length} connection rows, ${total} plaintext secret values in ${pendingRows.length} rows.`);
  for (const f of SECRET_FIELDS) console.log(`  ${f}: ${countsByField[f]}`);
  if (!apply) {
    console.log("No changes written. Re-run with --apply (and MARKETING_SECRET_KEY set) to encrypt.");
    return;
  }

  let updated = 0;
  for (const pending of pendingRows) {
    const row = rows.find((r) => r.id === pending.id);
    if (!row) continue;
    const data: Partial<Record<SecretFieldName, string>> = {};
    for (const f of pending.fields) {
      const value = row[f];
      if (typeof value === "string") data[f] = encryptSecretValue(value.trim());
    }
    await prisma.marketingPlatformConnection.update({ where: { id: pending.id }, data });
    updated += 1;
  }
  console.log(`Encrypted ${total} values across ${updated} rows.`);
}

main()
  .catch((error) => {
    console.error("encrypt-marketing-secrets failed:", error instanceof Error ? error.message : "unknown error");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
