const encoder = new TextEncoder();

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export default async function handler(request, context) {
  const secret = Netlify.env.get("NETLIFY_EDGE_IP_SECRET");
  const clientIp = context.ip;

  if (!secret || !clientIp) {
    return new Response(
      JSON.stringify({ error: "Login security service unavailable." }),
      {
        status: 503,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const timestamp = Date.now().toString();
  const message = `${clientIp}:${timestamp}`;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = toHex(
    await crypto.subtle.sign("HMAC", key, encoder.encode(message))
  );

  const headers = new Headers(request.headers);

  headers.delete("x-criv-client-ip");
  headers.delete("x-criv-ip-timestamp");
  headers.delete("x-criv-ip-signature");

  headers.set("x-criv-client-ip", clientIp);
  headers.set("x-criv-ip-timestamp", timestamp);
  headers.set("x-criv-ip-signature", signature);

  return context.next(
    new Request(request, { headers })
  );
}

export const config = {
  path: "/api/admin/login",
  method: "POST",
};
