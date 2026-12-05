import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

export const token = () => randomUUID().replaceAll("-", "");
export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const SHARE_DAYS = 7;
export const shareExpiry = () => new Date(Date.now() + SHARE_DAYS * 86_400_000).toISOString();

export function refresh() {
  revalidatePath("/c/[token]", "layout");
  revalidatePath("/m/[id]", "layout");
}
export const isTime = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
