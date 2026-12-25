// Remembers which signed-in screen a signed-out visitor asked for, so that
// signing in takes them there (an old project link, for example).

const PATH_KEY = "coid-return";
const ASK_KEY = "coid-return-ask";
const HOME = "/chat";

// Call inside a try: with site data blocked, even naming the storage throws.
const use = (storage) => storage ?? globalThis.sessionStorage;

/** Only the signed-in screens may be returned to. */
export const isAppPath = (path) => typeof path === "string" && /^\/(chat|code|settings)(\/[\w-]+)?$/.test(path);

export function rememberPath(path, storage) {
  if (!isAppPath(path)) return;
  try {
    use(storage).setItem(PATH_KEY, path);
    use(storage).setItem(ASK_KEY, "1");
  } catch {
    // Private browsing: signing in then opens the chats.
  }
}

export function returnPath(storage) {
  try {
    const path = use(storage).getItem(PATH_KEY);
    return isAppPath(path) ? path : HOME;
  } catch {
    return HOME;
  }
}

/** True once per visit to a signed-in screen: time to show the sign-in box. */
export function shouldAskToSignIn(storage) {
  try {
    const ask = use(storage).getItem(ASK_KEY) === "1";
    use(storage).removeItem(ASK_KEY);
    return ask;
  } catch {
    return false;
  }
}

export function forgetPath(storage) {
  try {
    use(storage).removeItem(PATH_KEY);
    use(storage).removeItem(ASK_KEY);
  } catch {
    // Nothing stored.
  }
}

// Going to Google's page empties this one. This keeps who was signed in and the
// message that could not be sent, for the same person coming back.
const LEFT_KEY = "coid-left";

export function rememberLeaving({ email, unsent }, storage) {
  // Leaving again after pressing Cancel at Google: keep what was kept before.
  if (!email && !unsent) return;
  try {
    use(storage).setItem(LEFT_KEY, JSON.stringify({ email: email || "", unsent: unsent || "" }));
  } catch {
    // Private browsing: only the unsent message is lost.
  }
}

/** Somebody else signed in: nothing the first person left may be shown. */
export function forgetOthers(email, storage) {
  try {
    const left = JSON.parse(use(storage).getItem(LEFT_KEY));
    if (left?.email && left.email !== email) forgetLeaving(storage);
  } catch {
    // Nothing stored.
  }
}

/** Forgets everything above, when the person signs out. */
export function forgetLeaving(storage) {
  forgetPath(storage);
  try {
    use(storage).removeItem(LEFT_KEY);
  } catch {
    // Nothing stored.
  }
}

/** The question a conversation ends with, when it has no answer yet. Notes on the screen do not count. */
export function openQuestion(messages) {
  const last = messages.findLast(({ role }) => role === "user" || role === "ai" || role === "preview");
  return last?.role === "user" ? last.content : "";
}

/** The message that was not sent, once. Empty when the conversation already holds it. */
export function takeUnsent(messages, storage) {
  try {
    const left = JSON.parse(use(storage).getItem(LEFT_KEY));
    use(storage).removeItem(LEFT_KEY);
    return typeof left?.unsent === "string" && left.unsent !== openQuestion(messages) ? left.unsent : "";
  } catch {
    return "";
  }
}
