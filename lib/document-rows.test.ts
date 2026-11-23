import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { lockInvoice, type Tx } from "@/lib/document-rows";

const scope = { userId: "user_1", businessId: "biz_1" };

// A transaction stand-in whose tagged-template $queryRaw records the SQL and values.
function fakeTx(rows: { id: string }[]) {
  const calls: { sql: string; values: unknown[] }[] = [];
  const tx = {
    $queryRaw: (strings: TemplateStringsArray, ...values: unknown[]) => {
      calls.push({ sql: strings.join("?"), values });
      return Promise.resolve(rows);
    },
  } as unknown as Tx;
  return { tx, calls };
}

describe("lockInvoice", () => {
  it("locks the invoice row scoped by id, user and business", async () => {
    const { tx, calls } = fakeTx([{ id: "inv_1" }]);
    await lockInvoice(tx, scope, "inv_1");

    expect(calls).toHaveLength(1);
    const sql = calls[0].sql.replace(/\s+/g, " ").trim();
    expect(sql).toBe('SELECT id FROM "Invoice" WHERE id = ? AND "userId" = ? AND "businessId" = ? FOR UPDATE');
    expect(calls[0].values).toEqual(["inv_1", "user_1", "biz_1"]);
  });

  it("returns true when the scoped invoice exists", async () => {
    expect(await lockInvoice(fakeTx([{ id: "inv_1" }]).tx, scope, "inv_1")).toBe(true);
  });

  it("returns false when no scoped invoice matches (deleted or another business's)", async () => {
    expect(await lockInvoice(fakeTx([]).tx, scope, "inv_1")).toBe(false);
  });
});
