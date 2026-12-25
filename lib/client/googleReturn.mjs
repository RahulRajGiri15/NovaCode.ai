// Google's answer comes back after the # of the front page's address.

/**
 * @returns {{ idToken: string } | { error: string } | null} null when the
 * address holds no answer from Google
 */
export function readGoogleReturn(hash) {
  const answer = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  if (answer.get("id_token")) return { idToken: answer.get("id_token") };
  if (answer.get("error")) return { error: answer.get("error") };
  return null;
}

/** What to tell the person. */
export const signInProblem = (error) =>
  error === "access_denied"
    ? "You were not signed in, because you cancelled on Google's page."
    : "Sign-in could not be finished. Please try again.";
