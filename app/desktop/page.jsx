import Link from "next/link";
import "../site.css";
import SiteNav from "@/components/site/SiteNav";
import SiteFooter from "@/components/site/SiteFooter";
import { desktopDownloads } from "@/lib/desktop.mjs";

export const metadata = {
  title: "Download",
  description:
    "COID AI for Windows: an assistant that runs on your own computer, with no usage limit. It chats, searches the web and works on your code.",
};

// The buttons point at this site; /desktop/<system> sends the visitor on to the file.
const WINDOWS_LINK = "/desktop/windows";
const INSTALLER_SIZE = "123 MB";
const SYSTEM_NAMES = { mac: "Mac", linux: "Linux" };

const DOES = [
  {
    title: "Chat with web search",
    text: "Ask anything. It searches the web by itself when a fact may have changed, and shows the pages it used.",
  },
  {
    title: "Coding in a folder you pick",
    text: "It reads and edits the files in that one folder and can run commands there. It asks before every command and before it deletes a file, and its file changes can be undone.",
  },
  {
    title: "Connectors",
    text: "Link it to services such as Notion or Linear, or add your own by pasting an address. It asks before it uses one.",
  },
  {
    title: "No usage limit",
    text: "The model runs on your computer, not on a shared service, so there is no daily allowance.",
  },
  {
    title: "Your data stays with you",
    text: "Your chats and the model are kept on your computer. Uninstalling removes the app and everything it downloaded.",
  },
];

// The file name stays on one line, so it reads as one name on a narrow phone.
const STEPS = [
  <>
    Press Download for Windows, then open the file when it has arrived. It is called{" "}
    <span className="whitespace-nowrap">COID-AI-Setup.exe</span>.
  </>,
  "COID AI is new and its installer is not signed yet, so Windows does not know it. Windows shows a notice that says \"Windows protected your PC\". Choose \"More info\", then \"Run anyway\".",
  "Open COID AI. It looks at your computer and suggests a model that fits. The model is downloaded once and is between 1.3 GB and 7.2 GB.",
  "Start a chat. No account is needed.",
];

export default function Desktop() {
  const files = desktopDownloads();
  const later = (system) =>
    files[system] ? (
      <a
        href={`/desktop/${system}`}
        rel="nofollow"
        aria-label={`Download for ${SYSTEM_NAMES[system]}`}
        className="site-link -my-2 inline-block py-2"
      >
        download
      </a>
    ) : (
      "coming soon"
    );
  return (
    <>
      <SiteNav />
      <main>
        <section className="site-container pb-12 pt-16">
          <h1 className="site-head site-head-hero">coid ai on your own computer</h1>
          {/* This lead has a full row to itself, so it runs wider than the shared 36ch. */}
          <p className="site-lead mt-5" style={{ maxWidth: "60ch" }}>
            A desktop app for Windows. It downloads a model once, then answers on your computer with no usage limit.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href={WINDOWS_LINK} rel="nofollow" className="btn btn-lg btn-primary">
              Download for Windows
            </a>
            <a href="#install" className="btn btn-lg btn-quiet">
              How to install
            </a>
          </div>
          <p className="readout mt-5">Windows 10 or 11. About {INSTALLER_SIZE}. Works from 4 GB of memory.</p>
        </section>

        <section className="site-container pb-16">
          <h2 className="site-head site-head-section">what it does</h2>
          <dl className="mt-8 border-t border-rule">
            {DOES.map(({ title, text }) => (
              <div key={title} className="grid gap-3 border-b border-rule py-6 wide:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] wide:gap-16">
                <dt className="text-lg text-ink">{title}</dt>
                <dd className="text-ink-2">{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="site-container pb-16">
          <div className="site-split">
            <div>
              <h2 className="site-head site-head-section">what you need</h2>
              <p className="mt-5 max-w-[40ch] text-ink-2">
                An ordinary Windows computer is enough. A graphics card makes answers faster, but is not needed.
              </p>
            </div>
            <table className="site-table">
              <caption className="sr-only">Which computers COID AI runs on, and what it needs</caption>
              <tbody>
                <tr>
                  <th scope="row">Windows 10 or 11</th>
                  <td>ready</td>
                </tr>
                <tr>
                  <th scope="row">Mac</th>
                  <td>{later("mac")}</td>
                </tr>
                <tr>
                  <th scope="row">Linux</th>
                  <td>{later("linux")}</td>
                </tr>
                <tr>
                  <th scope="row">Memory</th>
                  <td>4 GB or more</td>
                </tr>
                <tr>
                  <th scope="row">Free disk space for a model</th>
                  <td>1.3 to 7.2 GB</td>
                </tr>
                <tr>
                  <th scope="row">Size of the installer</th>
                  <td>about {INSTALLER_SIZE}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section id="install" className="site-container pb-24">
          <div className="grid gap-4 border-y border-rule py-8 wide:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] wide:gap-16">
            <h2 className="site-head site-head-section">how to install</h2>
            <div>
              <ol className="list-decimal space-y-3 pl-5 text-ink-2 marker:text-muted">
                {STEPS.map((step, index) => (
                  <li key={index}>{step}</li>
                ))}
              </ol>
              <p className="mt-6 text-ink-2">
                Already have COID AI? Open the new installer without removing the old version first. Your chats and models stay.
              </p>
            </div>
          </div>
          <p className="mt-8 max-w-[62ch] text-ink-2">
            A small model on your own computer makes mistakes. Check its answers and its work.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href={WINDOWS_LINK} rel="nofollow" className="btn btn-lg btn-primary">
              Download for Windows
            </a>
            <Link href="/" className="btn btn-lg btn-quiet">
              Use it in the browser
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
