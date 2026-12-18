// Tells the database which sign-in tokens to accept: the ones our own
// server signs (see lib/convexAuth.mjs). AUTH_JWKS is the public half of
// the signing key, set on the Convex deployment:
//
//   node scripts/make-auth-keys.mjs      prints both halves
//   npx convex env set AUTH_JWKS "..."   stores the public half
//
// Keep the issuers and the audience the same as in lib/data/access.mjs.
const provider = (issuer) => ({
  type: 'customJwt',
  applicationID: 'coid-ai',
  issuer,
  jwks: process.env.AUTH_JWKS,
  algorithm: 'RS256',
});

export default {
  providers: [provider('https://coidai.vercel.app'), provider('https://coidai.vercel.app/server')],
};
