import "../site.css";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import SignInButton from "@/components/site/SignInButton";
import Questions from "@/components/site/Questions";
import { questions } from "@/data/questions.mjs";
import { dailyLimits } from "@/lib/limits.mjs";

export const metadata = {
  title: "Help",
  description: "How to chat, build an app, share it, and what the free daily allowance covers.",
};

const HOW = [
  {
    title: "Chat",
    steps: [
      "Sign in with Google, then type a question in the box and press Enter.",
      "The answer appears as it is written. Press the square Stop key to cut it short.",
      "Your chats are listed down the left side, newest first. On a phone, tap the panel button at the top left to see them.",
      "The picker under the box chooses the model. Auto is the safe choice.",
    ],
  },
  {
    title: "Code",
    steps: [
      "Switch to Code at the top and describe the app you want in a sentence or two.",
      "The agent shows each step as it plans, writes files and checks its work. A build usually takes one to three minutes.",
      "The finished app runs in the Preview tab. The Code tab shows every file.",
      "To change something, describe the change in the same project. The share button opens a link you can send to anyone.",
    ],
  },
  {
    title: "Your account",
    steps: [
      "Settings shows how much of today's allowance you have used.",
      "To remove a chat or a project, press the bin beside its name in the list, then confirm.",
      "Sign out from the round account button at the top right.",
    ],
  },
];

export default function Help() {
  const limits = dailyLimits();
  return (
    <>
      <SiteNav />
      <main>
        <section className="site-container pb-8 pt-16">
          <h1 className="site-head site-head-hero">help</h1>
          <p className="site-lead mt-5">How to chat, build an app and share it.</p>
        </section>

        <section className="site-container pb-16">
          <div className="border-t border-rule">
            {HOW.map(({ title, steps }) => (
              <div key={title} className="grid gap-4 border-b border-rule py-8 wide:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] wide:gap-16">
                <h2 className="site-head text-4xl">{title}</h2>
                <ol className="max-w-[62ch] list-decimal space-y-3 pl-5 text-ink-2 marker:text-muted">
                  {steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </section>

        <section className="site-container pb-24">
          <h2 className="site-head site-head-section">questions</h2>
          <div className="mt-8">
            <Questions items={questions(limits)} />
          </div>
          <p className="mt-10">
            <SignInButton>Open COID AI</SignInButton>
          </p>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
