// Makes the key pair that signs database sign-in tokens.
//
//   node scripts/make-auth-keys.mjs
//
// It prints two values and saves nothing:
//   CONVEX_AUTH_PRIVATE_KEY  goes to the web server's settings (Vercel). Keep it secret.
//   AUTH_JWKS                goes to the database: npx convex env set AUTH_JWKS "<value>"
//
// Run it once per environment. Making a new pair signs everyone out of the
// database until both halves are replaced.

import { generateKeyPairSync } from "node:crypto";
import { jwksDataUri } from "../lib/convexAuth.mjs";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const pem = privateKey.export({ type: "pkcs8", format: "pem" });

console.log("CONVEX_AUTH_PRIVATE_KEY=" + Buffer.from(pem).toString("base64"));
console.log("");
console.log("AUTH_JWKS=" + jwksDataUri(pem));
