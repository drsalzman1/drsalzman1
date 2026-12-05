const FIREBASE_PROJECT_ID = "pinochle-game";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/.well-known/appspecific/com.chrome.devtools.json") {
      return new Response(null, { status: 204 });
    }

    if (url.pathname === "/api/ably-token" && request.method === "GET") {
      const authHeader = request.headers.get("Authorization") || "";
      const idToken = authHeader.replace(/^Bearer\s+/i, "");

      if (!idToken) {
        return jsonResponse({ error: "Missing token" }, 401);
      }

      try {
        const projectId = env.FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID;
        const uid = await verifyFirebaseToken(idToken, projectId);
        const tokenRequest = await createAblyTokenRequest(env.ABLY_API_KEY, uid);
        return jsonResponse(tokenRequest, 200);
      } catch (err) {
        console.error("Auth error:", err.message);
        return jsonResponse({ error: err.message }, 401);
      }
    }

    return env.ASSETS.fetch(request);
  }
};

function jsonResponse(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

async function verifyFirebaseToken(token, projectId) {
  const cleanProjectId = String(projectId || "").trim();
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid JWT format");

  const header = JSON.parse(base64UrlDecode(parts[0]));
  const payload = JSON.parse(base64UrlDecode(parts[1]));
  const now = Math.floor(Date.now() / 1000);

  const expectedIss = `https://securetoken.google.com/${cleanProjectId}`;

  if (payload.aud !== cleanProjectId) {
    throw new Error(`Invalid audience: got "${payload.aud}", expected "${cleanProjectId}"`);
  }
  if (payload.iss !== expectedIss) {
    throw new Error(`Invalid issuer: got "${payload.iss}", expected "${expectedIss}"`);
  }
  if (payload.exp <= now || !payload.sub) throw new Error("Token expired");

  const jwksRes = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  const { keys } = await jwksRes.json();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error("Signing key not found");

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signature = base64UrlToBytes(parts[2]);
  const isValid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    signature,
    data
  );

  if (!isValid) throw new Error("Invalid token signature");
  return payload.sub;
}

async function createAblyTokenRequest(apiKey, clientId) {
  const [keyName, keySecret] = apiKey.split(":");
  const ttl = 3600 * 1000;
  const timestamp = Date.now();
  const nonce = crypto.randomUUID();
  const capability = JSON.stringify({ "lobby:*": ["publish", "subscribe", "presence", "history"] });

  const signText = [keyName, ttl, capability, clientId, timestamp, nonce, ""].join("\n");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(keySecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(signText)
  );
  const mac = btoa(String.fromCharCode(...new Uint8Array(sigBuffer)));

  return { keyName, ttl, capability, clientId, timestamp, nonce, mac };
}

function base64UrlDecode(str) {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4 !== 0) {
    base64 += "=";
  }
  return atob(base64);
}

function base64UrlToBytes(str) {
  const binary = base64UrlDecode(str);
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
