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
