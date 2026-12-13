const GOOGLE_JWKS_URL = `https://www.${"googleapis.com"}/service_accounts/v1/jwk/securetoken@system.${"gserviceaccount.com"}`;
let cachedJwks = null;
let jwksExpiresAt = 0;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Silence Chrome DevTools automatic workspace discovery probe
    if (url.pathname === "/.well-known/appspecific/com.chrome.devtools.json") {
      return new Response(null, { status: 204 });
    }

    // Handle Ably token signing endpoint
    if (url.pathname === "/api/ably-token") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders() });
      }
      if (request.method !== "POST") {
        return jsonResponse({ error: "Method not allowed" }, 405);
      }
      return handleAblyTokenRequest(request, env);
    }

    // Fallback to static assets (/public)
    return env.ASSETS.fetch(request);
  }
};

async function handleAblyTokenRequest(request, env) {
  try {
    // 1. Extract & verify Firebase Bearer Token
    const authHeader = request.headers.get("Authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!idToken) {
      return jsonResponse({ error: "Missing Authorization header" }, 401);
    }

    const firebaseUser = await verifyFirebaseJwt(idToken, env.FIREBASE_PROJECT_ID);
    const uid = firebaseUser.sub;

    // 2. Parse gameType and optional matchId (prevents wildcard/colon injection)
    const body = await request.json().catch(() => ({}));
    const gameType = /^[a-z0-9_-]{1,32}$/i.test(body.gameType || "") ? body.gameType : "pinochle";

    if (body.matchId !== undefined && body.matchId !== null && !/^[a-zA-Z0-9_-]{4,64}$/.test(body.matchId)) {
      return jsonResponse({ error: "Invalid matchId format" }, 400);
    }

    // 3. Grant capabilities matching Ably Dashboard rules (lobby:* and game:*)
    const capability = {
      [`lobby:${gameType}`]: ["presence", "subscribe"]
    };

    if (body.matchId) {
      capability[`game:${body.matchId}`] = ["publish", "subscribe", "presence"];
    } else {
      capability["game:*"] = ["publish", "subscribe", "presence"];
    }

    // 4. Sign Ably TokenRequest locally via HMAC-SHA256
    const tokenRequest = await createAblyTokenRequest({
      apiKey: env.ABLY_API_KEY,
      clientId: uid,
      capability: JSON.stringify(capability),
      ttl: 3600 * 1000 // 1 hour in ms
    });

    return jsonResponse(tokenRequest, 200);
  } catch (err) {
    return jsonResponse({ error: err.message || "Unauthorized" }, 401);
  }
}

/**
 * Verifies a Firebase ID Token (RS256) using Google's public JWKs and Web Crypto.
 */
async function verifyFirebaseJwt(token, projectId) {
  if (!projectId) throw new Error("Missing FIREBASE_PROJECT_ID configuration");
  const cleanProjectId = projectId.trim();

  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed JWT");

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlDecodeString(headerB64));
  const payload = JSON.parse(base64UrlDecodeString(payloadB64));

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported JWT algorithm");
  }

  // Validate standard Firebase claims
  const now = Math.floor(Date.now() / 1000);
  const expectedIss = `https://securetoken.${"google.com"}/${cleanProjectId}`;

  if (payload.aud !== cleanProjectId) throw new Error("Invalid audience");
  if (payload.iss !== expectedIss) throw new Error("Invalid issuer");
  if (payload.exp <= now) throw new Error("Token expired");
  if (payload.iat > now + 60) throw new Error("Token issued in the future");
  if (!payload.sub || typeof payload.sub !== "string") throw new Error("Missing subject UID");

  // Fetch & cache Google's public keys (retry once on key rotation)
  let jwks = await getGoogleJwks(false);
  let jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    jwks = await getGoogleJwks(true);
    jwk = jwks.keys.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error("Matching JWK not found");

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedData = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlDecodeBytes(signatureB64);

  const isValid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, signature, signedData);
  if (!isValid) throw new Error("Invalid JWT signature");

  return payload;
}

async function getGoogleJwks(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && now < jwksExpiresAt) {
    return cachedJwks;
  }

  const res = await fetch(GOOGLE_JWKS_URL);
  if (!res.ok) throw new Error("Failed to fetch Google JWKs");

  // Respect Cache-Control max-age header from Google
  const cacheControl = res.headers.get("Cache-Control") || "";
  const match = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = match ? parseInt(match[1], 10) : 3600;

  cachedJwks = await res.json();
  jwksExpiresAt = now + maxAgeSec * 1000;
  return cachedJwks;
}

/**
 * Generates an Ably TokenRequest signed with HMAC-SHA256 (zero external SDK needed).
 */
async function createAblyTokenRequest({ apiKey, clientId, capability, ttl }) {
  if (!apiKey) throw new Error("Missing ABLY_API_KEY configuration");
  const [keyName, keySecret] = apiKey.trim().split(":");
  if (!keyName || !keySecret) throw new Error("Malformed ABLY_API_KEY");

  const timestamp = Date.now();
  const nonce = crypto.randomUUID().replace(/-/g, "");

  // Ably requires exact newline-delimited field ordering for the HMAC MAC string
  const signText = [
    keyName,
    ttl,
    capability,
    clientId,
    timestamp,
    nonce,
    "" // trailing newline required by Ably spec
  ].join("\n");

  const keyData = new TextEncoder().encode(keySecret);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const macBuffer = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(signText));
  const mac = btoa(String.fromCharCode(...new Uint8Array(macBuffer)));

  return {
    keyName,
    ttl,
    capability,
    clientId,
    timestamp,
    nonce,
    mac
  };
}

// --- Helpers ---

function base64UrlDecodeString(b64Url) {
  return new TextDecoder().decode(base64UrlDecodeBytes(b64Url));
}

function base64UrlDecodeBytes(b64Url) {
  const b64 = b64Url.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(b64Url.length / 4) * 4, "=");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders()
    }
  });
}
