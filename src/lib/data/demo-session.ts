import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { UserRole } from "@/types/database";
import { DEMO_COOKIE_NAME } from "@/lib/supabase/middleware";

interface DemoSessionPayload {
  userId: string;
  email: string;
  fullName: string;
  role: UserRole;
  exp: number;
}

function getSecret(): string {
  return process.env.DEMO_SESSION_SECRET || "av-stock-control-local-demo-hmac-key";
}

function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}

function sign(payloadB64: string): string {
  return createHmac("sha256", getSecret()).update(payloadB64).digest("base64url");
}

export function createSignedDemoToken(payload: Omit<DemoSessionPayload, "exp">): string {
  const fullPayload: DemoSessionPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 días
  };
  const payloadB64 = toBase64Url(JSON.stringify(fullPayload));
  const sig = sign(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySignedDemoToken(token: string | undefined): DemoSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = sign(payloadB64);

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as DemoSessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    if (parsed.role !== "admin" && parsed.role !== "operador") return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getDemoSession(): Promise<DemoSessionPayload | null> {
  const store = await cookies();
  return verifySignedDemoToken(store.get(DEMO_COOKIE_NAME)?.value);
}

export async function setDemoSessionCookie(payload: Omit<DemoSessionPayload, "exp">): Promise<void> {
  const store = await cookies();
  const token = createSignedDemoToken(payload);
  store.set(DEMO_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearDemoSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(DEMO_COOKIE_NAME);
}
