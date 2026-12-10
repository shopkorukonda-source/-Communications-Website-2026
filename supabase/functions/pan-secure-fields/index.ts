import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

// This function is hosted in the SLV PAN data project. Staff authenticate
// against the existing Shop Manager Auth project; no service key reaches the browser.
const STORE_URL = Deno.env.get("SUPABASE_URL")!;
const STORE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const AUTH_URL = "https://rxrzzxtpkxnolbsrbymi.supabase.co";
const AUTH_PUBLISHABLE_KEY = "sb_publishable_YoB_rYUUMsaaCGXFue9_eg_gbWfDOa3";
const store = createClient(STORE_URL, STORE_SERVICE_KEY, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const enc = new TextEncoder();
const b64 = (bytes: Uint8Array) => btoa(Array.from(bytes, b => String.fromCharCode(b)).join(""));
const unb64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));

async function encryptionKey(): Promise<CryptoKey> {
  const { data, error } = await store.rpc("slv_get_aadhaar_encryption_key");
  if (error || typeof data !== "string") throw new Error("Encryption key unavailable");
  const raw = unb64(data);
  if (raw.length !== 32) throw new Error("Encryption key has an invalid length");
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]);
}

async function seal(value: string, trackingId: string, purpose: string, key: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = enc.encode("slv-pan-form93|" + trackingId + "|" + purpose + "|v1");
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData, tagLength: 128 },
    key,
    enc.encode(value),
  );
  return { ciphertext: b64(new Uint8Array(encrypted)), iv: b64(iv) };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token || token === authorization) return json({ error: "Login required" }, 401);

    // Verify the user against the existing Shop Manager Auth project.
    const staffClient = createClient(AUTH_URL, AUTH_PUBLISHABLE_KEY, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false },
    });
    const { data: authData, error: authError } = await staffClient.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Session expired. Please sign in again." }, 401);

    const { data: profile, error: profileError } = await staffClient
      .from("profiles").select("role,is_active").eq("id", authData.user.id).maybeSingle();
    if (profileError || profile?.is_active !== true ||
        !["admin", "employee"].includes(String(profile?.role || "").toLowerCase())) {
      return json({ error: "Active Admin or Employee access required." }, 403);
    }

    const body = await req.json();
    const trackingId = String(body.tracking_id || "").trim().toUpperCase();
    if (!/^[A-Z0-9-]{8,40}$/.test(trackingId)) return json({ error: "Invalid SLV tracking ID." }, 400);

    if (body.action === "save") {
      const applicant = String(body.aadhaar || "").replace(/\D/g, "");
      const representative = String(body.representative_aadhaar || "").replace(/\D/g, "");
      if (!/^\d{12}$/.test(applicant)) return json({ error: "Applicant Aadhaar must contain 12 digits." }, 400);
      if (representative && !/^\d{12}$/.test(representative)) {
        return json({ error: "Representative Assessee Aadhaar must contain 12 digits." }, 400);
      }

      const key = await encryptionKey();
      const applicantBox = await seal(applicant, trackingId, "applicant", key);
      const representativeBox = representative
        ? await seal(representative, trackingId, "representative", key)
        : null;
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const { error } = await store.from("pan_form93_secure_data").upsert({
        tracking_id: trackingId,
        aadhaar_ciphertext: applicantBox.ciphertext,
        aadhaar_iv: applicantBox.iv,
        aadhaar_last4: applicant.slice(-4),
        representative_aadhaar_ciphertext: representativeBox?.ciphertext ?? null,
        representative_aadhaar_iv: representativeBox?.iv ?? null,
        representative_aadhaar_last4: representative ? representative.slice(-4) : null,
        key_version: 1,
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      }, { onConflict: "tracking_id" });
      if (error) throw error;

      return json({
        success: true,
        encrypted: true,
        aadhaar_last4: applicant.slice(-4),
        expires_at: expiresAt,
      });
    }

    if (body.action === "metadata") {
      const { data, error } = await store.from("pan_form93_secure_data")
        .select("aadhaar_last4,representative_aadhaar_last4,key_version,expires_at")
        .eq("tracking_id", trackingId).maybeSingle();
      if (error) throw error;
      return json({ success: true, data: data ?? null });
    }

    if (body.action === "delete") {
      const { error } = await store.from("pan_form93_secure_data")
        .delete().eq("tracking_id", trackingId);
      if (error) throw error;
      return json({ success: true, deleted: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (error) {
    console.error("PAN secure-field operation failed:", error);
    return json({ error: "Unable to securely process the PAN application." }, 500);
  }
});