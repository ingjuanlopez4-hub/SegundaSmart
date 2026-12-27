import Link from "next/link";
import { db } from "@/lib/db";
import { reportPeriod, timestamp } from "@/lib/monthly-report";
import { Prisma } from "@prisma/client";
import { formatMoney } from "@/lib/money";
import { PrivateAmount } from "./PrivateAmount";

export async function LinkedSales({ businessId }: { businessId: string }) {
  const { start, end } = reportPeriod();
  const sold = timestamp(Prisma.sql`s.soldAt`);
  const [row] = await db.$queryRaw<{ amount: bigint }[]>`
    SELECT COALESCE(SUM(s.amountCents), 0) AS amount
    FROM Sale s JOIN Opportunity o ON o.saleId=s.id AND o.businessId=s.businessId AND o.productId=s.productId
    WHERE s.businessId=${businessId} AND ${sold} >= ${start} AND ${sold} < ${end}`;
  return <Link href="/app/resultados">Ventas vinculadas a clientes este mes · <PrivateAmount>{formatMoney(Number(row.amount))}</PrivateAmount> MXN</Link>;
}
