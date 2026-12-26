// The privacy page, in plain words. Every line must stay true in the code:
// change it together with what the site stores or sends.
import { PROVIDERS, availableModels } from "../lib/models.mjs";

export const SUPPORT_EMAIL = "support@coidcompany.com";
export const UPDATED = "26 December 2026";

/** The model services this site sends messages to, by name. */
export function modelServices(env = process.env) {
  const entries = [...availableModels(env, "chat"), ...availableModels(env, "code")];
  const names = [...new Set(entries.map((entry) => PROVIDERS[entry.provider].label))];
  if (!names.length) return PROVIDERS.gemini.label;
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

export function privacy(env = process.env) {
  return [
    {
      title: "Who we are",
      text: [`COID AI is made by COID. For any question about your data, write to ${SUPPORT_EMAIL}.`],
    },
    {
      title: "What we keep",
      text: [
        "Your account: the name, email address and picture that Google gives us when you sign in. We never see your Google password.",
        "Your work: your chats, your projects and the files in them, so you can open them again. Only you can open them in COID AI.",
        "Your daily count: how many messages, builds and repairs you used on each day.",
      ],
    },
    {
      title: "Who else gets data",
      text: [
        `Your message goes to an AI service that writes the answer. Today we use: ${modelServices(env)}. It receives your message, the earlier messages in that chat and, in Code mode, the project's files. It does not receive your name or email from us. We use the free service, so what it receives may be used to improve its products, and people there may read some of it. Do not paste passwords or private details.`,
        "CodeSandbox runs the apps you build in Code mode, inside the preview. If you press \"Open a link you can share\" or \"Open the files in CodeSandbox\", a copy of the project's files is put on CodeSandbox, and anyone who has its address can open it. Deleting the project here does not delete that copy.",
        "Google signs you in. Convex stores your account, chats and projects. Vercel runs this website. Like most websites, these services see your internet address when your browser connects to them. Our pages connect your browser to Google only when you press Continue with Google, accept cookies, or are signed in with a Google picture.",
        "We do not sell your data, and we do not show ads.",
      ],
    },
    {
      title: "Cookies",
      text: [
        "One cookie keeps you signed in for up to 30 days. Another one lasts up to ten minutes while you sign in. Both are needed, so we do not ask about them. If you have to sign in again in the middle of a chat, this tab keeps your email address and the message you could not send until you are back. Your browser also remembers your name and picture until you sign out, and small choices, such as the model you picked.",
        "We ask before we use cookies to count visits. Only if you press Accept does your browser load Google Analytics, which sets cookies named _ga. It tells Google which public pages were opened (Home, Download, Help and Privacy), which site or campaign brought you here, roughly where in the world you are, and what kind of device you use. Its script runs apart from our pages, and we tell it only which public page you opened and where you came from. It is removed while a chat, Code or settings screen is open, and those screens are not counted. Its advertising features are off.",
        "If you press Decline, or your browser asks sites not to track you, Google Analytics is not loaded and its cookies are removed. To change your answer, press Cookies at the bottom of any of those public pages. That link is not shown when your browser has already said no for you.",
      ],
    },
    {
      title: "How long we keep it",
      text: [
        "Your chats and projects stay until you delete them. To delete one, press the bin beside its name, then confirm. It is then removed from our database. A private safety copy may hold it for longer.",
        `To delete your whole account and everything in it, safety copies included, write to ${SUPPORT_EMAIL} from the email address you sign in with. We answer within 30 days.`,
      ],
    },
    {
      title: "The desktop app",
      text: [
        "The COID AI app for Windows needs no account. It answers on your own computer and keeps your chats there; they are not sent to us. It downloads the model from Hugging Face, and the program that runs the model from GitHub. When it searches the web, or uses a service you connected, what it looks up goes to that service. Once a day the app asks our server for the newest version number. Nothing about you or your chats is sent. When you download the installer, or the app asks for the version number, our server notes your internet address and the time, as web servers do.",
      ],
    },
    {
      title: "Your rights",
      text: [
        `You can ask us for a copy of your data, or ask us to correct or delete it. Write to ${SUPPORT_EMAIL}. The law where you live may give you more rights, and we respect those too.`,
      ],
    },
    {
      title: "Changes",
      text: ["When something here changes, we change this page and the date at the top."],
    },
  ];
}
