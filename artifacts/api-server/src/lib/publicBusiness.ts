import { db, businessesTable } from "@workspace/db";
import { eq, asc } from "drizzle-orm";

/**
 * Resolve the operating business for public (external) self-signup.
 *
 * MyCPE operates the platform as a single staffing company, so external
 * candidates (and later, US clients) register against the oldest active
 * business. Records still carry a real `business_id`, keeping the model
 * multi-tenant-clean should additional operating tenants be added later.
 */
export async function getPublicBusiness() {
  const [biz] = await db
    .select()
    .from(businessesTable)
    .where(eq(businessesTable.isActive, true))
    .orderBy(asc(businessesTable.id))
    .limit(1);
  return biz ?? null;
}
