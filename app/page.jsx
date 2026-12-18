import Image from "next/image";
import "./site.css";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import SignInButton from "@/components/site/SignInButton";
import SignedInRedirect from "@/components/site/SignedInRedirect";
import Questions from "@/components/site/Questions";
import { questions } from "@/data/questions.mjs";
import { dailyLimits } from "@/lib/limits.mjs";

export const metadata = {
  title: "COID AI: a free assistant that chats and builds web apps",
  description:
    "Ask a question and get an answer, or describe a small web app and watch it get built and run in your browser. Free, with a daily allowance.",
};

export default function Home() {
  const limits = dailyLimits();
  return (
    <>
      <SignedInRedirect />
      <SiteNav />
      <main>
        <section className="site-container site-hero">
          <div>
            <h1 className="site-head site-head-hero">
              <span className="block">ask anything.</span>
              <span className="block"><span className="text-verb">build</span> something real.</span>
            </h1>
            <p className="site-lead mt-6">A free assistant that answers questions and builds working web apps.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <SignInButton>Continue with Google</SignInButton>
              <a href="#work" className="btn btn-lg btn-quiet">
                See it work
              </a>
            </div>
          </div>
          <figure className="site-shot" data-slot="hero" data-kind="product">
            <Image
              src="/screens/code-laptop.png"
              alt="Code mode in COID AI: a request for a to-do list on the left, and the finished app running on the right."
              width={1180}
              height={740}
              priority
              sizes="(min-width: 60rem) 56vw, 100vw"
            />
          </figure>
        </section>

        <section id="work" className="site-container site-section">
          <div className="site-split">
            <div>
              <h2 className="site-head site-head-section">chat that shows its work</h2>
              <p className="mt-5 max-w-[40ch] text-ink-2">
                Answers arrive as they are written, with tables and code set out properly. Every chat is saved, and each
                answer says which model wrote it.
              </p>
            </div>
            <figure className="site-shot" data-slot="chat" data-kind="product">
              <Image
                src="/screens/chat-laptop.png"
                alt="Chat mode: a question about planets, answered with a table and a short piece of code."
                width={2360}
                height={1480}
                sizes="(min-width: 60rem) 56vw, 100vw"
              />
            </figure>
          </div>
        </section>

        <section className="site-container site-section">
          <div className="site-split site-split-flip">
            <div>
              <h2 className="site-head site-head-section">one sentence in, a running app out</h2>
              <p className="mt-5 max-w-[44ch] text-ink-2">
                In Code mode an agent plans the app, writes each file, runs it and fixes its own mistakes. Ask for a
                change in plain words and it edits the same project.
              </p>
            </div>
            <figure className="site-shot mx-auto w-full max-w-[17rem]" data-slot="code-phone" data-kind="product">
              <Image
                src="/screens/code-phone.png"
                alt="Code mode on a phone, showing the app that was built."
                width={390}
                height={844}
                sizes="17rem"
              />
            </figure>
          </div>
        </section>

        <section className="site-container site-section">
          <div className="site-split">
            <div>
              <h2 className="site-head site-head-section">what free gets you</h2>
              <p className="mt-5 max-w-[40ch] text-ink-2">
                The model services are shared by everyone, so each person gets a fair share every day.
              </p>
            </div>
            <table className="site-table">
              <caption className="sr-only">The free daily allowance</caption>
              <tbody>
                <tr>
                  <th scope="row">Chat messages</th>
                  <td>{limits.chat} a day</td>
                </tr>
                <tr>
                  <th scope="row">App builds and changes</th>
                  <td>{limits.build} a day</td>
                </tr>
                <tr>
                  <th scope="row">Repairs the agent makes to its own work</th>
                  <td>{limits.fix} a day</td>
                </tr>
                <tr>
                  <th scope="row">Saved chats and projects</th>
                  <td>kept</td>
                </tr>
                <tr>
                  <th scope="row">Price</th>
                  <td>free</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="site-container site-section">
          <h2 className="site-head site-head-section">questions</h2>
          <div className="mt-8">
            <Questions items={questions(limits)} linkTo="/help" />
          </div>
          <div className="mt-12">
            <SignInButton>Continue with Google</SignInButton>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
