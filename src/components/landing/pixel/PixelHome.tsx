/* eslint-disable @next/next/no-img-element -- pixel art must not be resampled, and <picture> swaps the phone and desktop screenshots */
import type { CSSProperties } from "react";
import Link from "next/link";
import { XP_REWARDS } from "@/lib/xp";
import { Atkinson_Hyperlegible, Jersey_15 } from "next/font/google";
import PixelHomeRuntime from "./PixelHomeRuntime";
import "./pixel-home.css";

// The public homepage, shown to signed-out visitors at "/".
//
// This component is the static page: every section, in order. The moving parts
// (canvas scenes, the lecture-to-quest steps, the boss fight, ranks, the XP
// chip) are started by PixelHomeRuntime, which finds elements by the ids and
// classes used here. Keep them in step with ./runtime when you change markup.
//
// The page deliberately has its own look (see pixel-home.css), so it does not
// use the dashboard's Tailwind utilities or globals.css classes.

// Headings and labels.
const jersey = Jersey_15({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-jersey",
  display: "swap",
});

// Body copy.
const atkinson = Atkinson_Hyperlegible({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-atkinson",
  display: "swap",
});

/** Inline custom properties, such as the reveal delay `--d`. */
const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;

const SECTIONS = [
  { href: "#how", label: "How it works" },
  { href: "#app", label: "Inside the app" },
  { href: "#boss", label: "Fight a boss" },
  { href: "#remember", label: "Why it sticks" },
  { href: "#ranks", label: "Ranks" },
] as const;

// Real screenshots of the app with a sample student's data. The phone crops
// are used up to 1000px wide.
const SHOTS = [
  {
    key: "dash",
    tab: "Dashboard",
    bar: "StudyQuest: dashboard",
    title: "Your day on one screen",
    text: "Today's quest tells you what to study next and how long it takes. Your level, your streak and the days left to the exam sit right beside it.",
    alt: "The StudyQuest dashboard. A card called Today's quest says 1 of 2 done, about 3 minutes left, with the final exam in 21 days and a Start review button. Below it, a student called Noa is level 7 with a 9-day streak.",
  },
  {
    key: "course",
    tab: "Course map",
    bar: "StudyQuest: course map",
    title: "Each chapter, topic by topic",
    text: "Every topic shows how well you know it. At the end of the chapter, the boss fight is waiting.",
    alt: "The course page. The chapter Regular languages is complete with four topics: Deterministic automata, Nondeterminism, Regular expressions and The pumping lemma, followed by an Episode Boss Fight tile. A second chapter starts with Context-free grammars.",
  },
  {
    key: "quiz",
    tab: "Quiz",
    bar: "StudyQuest: quiz",
    title: "Questions that explain themselves",
    text: `Answer, see why it is right, and collect the XP. A multiple-choice answer is worth ${XP_REWARDS.mcq_correct}.`,
    alt: "A quiz on Context-free grammars. The question asks which machine recognises exactly the context-free languages. Pushdown automaton is marked correct, plus 10 XP floats above, and the feedback explains why.",
  },
  {
    key: "boss",
    tab: "Boss fight",
    bar: "StudyQuest: boss fight",
    title: "The chapter boss, for real",
    text: "One long quiz across the whole chapter. Here the first answer has landed and the boss is down to 83%.",
    alt: "A boss fight for the chapter Regular languages. The boss health bar is at 83 percent, hero health is 100, and the battle log shows one hit for 15 XP. The feedback reads Critical Hit.",
  },
] as const;

const ALSO = [
  {
    title: "A countdown to exam day",
    text: "Set the date and each day tells you what to study, so the last week is not a panic.",
  },
  {
    title: "Past exams, rehearsed",
    text: "Add past exams and sit them timed or untimed. You get a predicted score and the gaps still worth closing.",
  },
  {
    title: "A home for stubborn mistakes",
    text: "Miss a question twice and it lands in your Grimoire, ready to be cleared.",
  },
  {
    title: "A streak that forgives",
    text: "Seven days in a row earns a freeze token. It covers you when life gets in the way.",
  },
] as const;

export default function PixelHome() {
  return (
    <div id="pxh" className={`pxh ${jersey.variable} ${atkinson.variable}`}>
      <a className="skip" href="#main">
        Skip to content
      </a>

      <header className="nav" id="nav">
        <a className="logo" href="#top" aria-label="StudyQuest, top of page">
          <img src="/home/crest1.png" width={48} height={48} alt="" />
          <span>StudyQuest</span>
        </a>
        <nav aria-label="Main">
          {SECTIONS.map((s) => (
            <a key={s.href} href={s.href}>
              {s.label}
            </a>
          ))}
        </nav>
        {/* XP won on this page. Hidden until the visitor answers something. */}
        <a className="chip" id="chip" href="#ranks" hidden>
          <img id="chipCrest" src="/home/crest0.png" width={36} height={36} alt="" />
          <b id="chipLv">Level 1</b>
          <span className="chip-bar" aria-hidden="true">
            <i id="chipFill" />
          </span>
          <span className="chip-xp">
            <span data-bank>0</span> XP
          </span>
        </a>
        <Link className="login" href="/sign-in">
          Log in
        </Link>
        <Link className="btn go" href="/sign-up">
          Start studying
        </Link>
        <i className="prog" id="prog" aria-hidden="true" />
      </header>

      <main id="main">
        <section className="hero" id="top">
          <canvas
            id="scene"
            role="img"
            aria-label="Pixel art at dusk: students read by a campfire outside a library with glowing windows. Behind them a lit path zigzags up a snowy mountain to an observatory on the summit."
          />
          <h1>
            Climb to exam day, <br />
            one topic at a time
          </h1>
          <div className="hero-foot">
            <p>Your lecture PDFs become a trail of topics, questions that explain themselves, and XP.</p>
            <div className="cta">
              <Link className="btn" href="/sign-up">
                Start studying
              </Link>
              <a className="btn alt" href="#boss">
                Fight a boss now
              </a>
            </div>
          </div>
        </section>

        {/* A lecture page turns into topics, then into a question. */}
        <section className="forge" id="how">
          <div className="fg-in">
            <h2 data-rv>A lecture goes in. A quest comes out.</h2>
            <ol className="fg-steps" aria-label="The three steps">
              <li>
                <button type="button" data-go="1">
                  <b>1</b>
                  <span>Lecture</span>
                </button>
              </li>
              <li>
                <button type="button" data-go="2">
                  <b>2</b>
                  <span>Topics</span>
                </button>
              </li>
              <li>
                <button type="button" data-go="3">
                  <b>3</b>
                  <span>Question</span>
                </button>
              </li>
            </ol>
            <div className="fg-stage">
              <div className="fg-col fg-c1">
                <div className="fg-view">
                  <div
                    className="fg-sheet"
                    role="img"
                    aria-label="A page from a lecture PDF called Lecture 3 - Automata. Three sentences are highlighted: A DFA reads one symbol per transition. Every NFA has an equivalent DFA, by the subset construction. Regular expressions describe exactly the regular languages."
                  >
                    <p className="fg-file">
                      <i />
                      Lecture 3 - Automata.pdf
                    </p>
                    <div className="fg-paper">
                      <p className="fg-h">3. Finite automata</p>
                      <i className="fg-ln" style={vars({ "--w": "94%" })} />
                      <i className="fg-ln" style={vars({ "--w": "70%" })} />
                      <p className="fg-mk" style={vars({ "--i": 0 })}>
                        A DFA reads one symbol per transition.
                      </p>
                      <i className="fg-ln" style={vars({ "--w": "86%" })} />
                      <img className="fg-dfa" src="/home/forge-dfa.png" width={210} height={66} alt="" />
                      <i className="fg-ln" style={vars({ "--w": "90%" })} />
                      <p className="fg-mk" style={vars({ "--i": 1 })}>
                        Every NFA has an equivalent DFA, by the subset construction.
                      </p>
                      <i className="fg-ln" style={vars({ "--w": "62%" })} />
                      <p className="fg-mk" style={vars({ "--i": 2 })}>
                        Regular expressions describe exactly the regular languages.
                      </p>
                      <i className="fg-ln" style={vars({ "--w": "78%" })} />
                      <i className="fg-scan" />
                    </div>
                  </div>
                </div>
                <div className="fg-cap">
                  <h3>Upload your own material</h3>
                  <p>
                    Drop in a lecture PDF, in English or Hebrew. It is split into topics and laid out in the order to
                    learn them.
                  </p>
                </div>
              </div>
              <i className="fg-arrow fg-a1" aria-hidden="true" />
              <div className="fg-col fg-c2">
                <div className="fg-view" data-n="2">
                  <div className="fg-trail">
                    <ol className="fg-map" aria-label="The topics found in the lecture, in order">
                      <li className="fg-stop" style={vars({ "--x": 31, "--y": 16, "--i": 0 })}>
                        <i className="fg-node" aria-hidden="true" />
                        <i className="fg-flag" aria-hidden="true" />
                        <span className="fg-name">
                          <b>Deterministic automata</b>
                        </span>
                      </li>
                      <li className="fg-stop" style={vars({ "--x": 46, "--y": 47, "--i": 1 })}>
                        <i className="fg-node" aria-hidden="true" />
                        <span className="fg-name">
                          <b>Nondeterminism</b>
                        </span>
                      </li>
                      <li className="fg-stop" style={vars({ "--x": 31, "--y": 78, "--i": 2 })}>
                        <i className="fg-node" aria-hidden="true" />
                        <span className="fg-name">
                          <b>Regular expressions</b>
                        </span>
                      </li>
                    </ol>
                    <i className="fg-you" aria-hidden="true" />
                  </div>
                </div>
                <div className="fg-cap">
                  <h3>It becomes a trail of topics</h3>
                  <p>Each key idea in your pages becomes a stop, laid out in the order to learn them.</p>
                </div>
              </div>
              <i className="fg-arrow fg-a2" aria-hidden="true" />
              <div className="fg-col fg-c3">
                <div className="fg-view" data-n="3">
                  <div className="fg-card">
                    <p className="fg-topic">Deterministic automata</p>
                    <p className="fg-q" id="fgQ">
                      A DFA reads the string 0110. How many transitions does it take?
                    </p>
                    <div className="fg-opts" role="group" aria-labelledby="fgQ">
                      <button type="button" className="fg-opt" data-n="A">
                        3
                      </button>
                      <button type="button" className="fg-opt" data-n="B">
                        4
                      </button>
                      <button type="button" className="fg-opt" data-n="C">
                        5
                      </button>
                      <button type="button" className="fg-opt fg-wide" data-n="D">
                        It depends on the DFA
                      </button>
                    </div>
                    <div className="fg-why" aria-live="polite">
                      <p className="fg-hint">Your turn. Pick an answer.</p>
                    </div>
                  </div>
                </div>
                <div className="fg-cap">
                  <h3>Clear topics by answering</h3>
                  <p>
                    Multiple choice and open questions, written from your pages. Solved it on paper? Send a photo and it
                    gets marked.
                  </p>
                </div>
              </div>
            </div>
            <button type="button" className="btn alt fg-again">
              Play again
            </button>
          </div>
        </section>

        {/* The course as a trail of stops. The runtime draws the map and fills #stops and #sayBody. */}
        <section className="how" id="trail">
          <h2 data-rv>Your whole course, on one map</h2>
          <p className="lead" data-rv>
            Pick a stop on the trail to see what waits there.
          </p>
          <div className="atlas" data-rv>
            <div className="world" id="world">
              <div className="world-in">
                <canvas
                  id="map"
                  width={480}
                  height={128}
                  role="img"
                  aria-label="A pixel map. A trail leads from the library over a bridge, through finished topics marked with flags, to the current topic, then the ones still ahead, and ends at the observatory."
                />
                <div id="stops" />
              </div>
            </div>
            <div className="say" id="say">
              <div className="say-body" id="sayBody" aria-live="polite" />
              <div className="say-nav">
                <button type="button" id="prev" aria-label="Previous stop">
                  <i />
                </button>
                <span id="sayN" />
                <button type="button" id="next" aria-label="Next stop">
                  <i />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Real screenshots, in tabs. Without the runtime all four show, one under the other. */}
        <section className="app" id="app">
          <h2 data-rv>And this is the real thing</h2>
          <p className="lead" data-rv>
            Screenshots of StudyQuest as it is today, with a sample student&apos;s course.
          </p>
          <div className="shots" id="shots" data-rv>
            <div className="tabs" role="tablist" aria-label="Screens of the app">
              {SHOTS.map((s, i) => (
                <button
                  key={s.key}
                  type="button"
                  role="tab"
                  id={`tab${i}`}
                  aria-controls={`shot${i}`}
                  aria-selected={i === 0}
                  tabIndex={i === 0 ? undefined : -1}
                >
                  {s.tab}
                </button>
              ))}
            </div>
            <div className="deck">
              {SHOTS.map((s, i) => (
                <figure key={s.key} className="shot" id={`shot${i}`} role="tabpanel" aria-labelledby={`tab${i}`}>
                  <div className="frame">
                    <p className="bar" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <span>{s.bar}</span>
                    </p>
                    <picture>
                      <source media="(max-width:1000px)" srcSet={`/home/app-${s.key}-p.webp`} width={780} height={1280} />
                      <img
                        src={`/home/app-${s.key}-d.webp`}
                        width={1200}
                        height={836}
                        alt={s.alt}
                        loading="lazy"
                        decoding="async"
                      />
                    </picture>
                  </div>
                  <figcaption>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* A three-question boss fight. The runtime writes each round into #round. */}
        <section className="boss" id="boss">
          <div className="boss-in">
            <div className="boss-copy" data-rv>
              <h2>Every chapter ends with a boss</h2>
              <p>
                The last stop of a chapter is its boss: one long quiz across the whole chapter, where every correct
                answer lands a hit. This one takes three.
              </p>
              <ul>
                <li>
                  <b>+{XP_REWARDS.boss_mcq_correct} XP</b> for each hit
                </li>
                <li>
                  <b>+{XP_REWARDS.boss_completion_flat} XP</b> for finishing
                </li>
                <li>
                  <b>Double</b> for a flawless fight
                </li>
              </ul>
            </div>
            <div className="duel" id="duel" data-rv>
              <div className="arena" id="arena">
                <canvas
                  id="foe"
                  role="img"
                  aria-label="Pixel art boss: a hooded figure with burning eyes and a mortarboard, its shoulders heaped with marked exam papers."
                />
                <div className="hud">
                  <span className="foe-name">Chapter boss: Automata</span>
                  <div className="hp" id="hp" role="img" aria-label="Boss health: 3 of 3">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
                <span className="xp" id="xp">
                  0 XP
                </span>
              </div>
              <div className="box" id="box">
                <div id="round" />
              </div>
              <p className="keys" id="keys">
                Tip: press 1 to 4 to answer.
              </p>
            </div>
          </div>
        </section>

        {/* Spaced review: tap a campfire to skip a review and see what is left on exam day. */}
        <section className="remember" id="remember">
          <h2 data-rv>Topics come back before you forget them</h2>
          <p className="lead" data-rv>
            Answer one correctly and it returns after 1 day, then 6, then about 15. Miss it and you see it again
            tomorrow.
          </p>
          <ol className="camps" id="camps" data-rv>
            <li>
              <div className="camp">
                <canvas width={60} height={54} data-camp="0" />
                <b>Today</b>
                <span>Learn it</span>
              </div>
            </li>
            <li>
              <button type="button" className="camp" aria-pressed="true">
                <canvas width={60} height={54} data-camp="1" />
                <b>Day 1</b>
                <span>First review</span>
              </button>
            </li>
            <li>
              <button type="button" className="camp" aria-pressed="true">
                <canvas width={60} height={54} data-camp="2" />
                <b>Day 6</b>
                <span>Second review</span>
              </button>
            </li>
            <li>
              <button type="button" className="camp" aria-pressed="true">
                <canvas width={60} height={54} data-camp="3" />
                <b>Day 15</b>
                <span>Third review</span>
              </button>
            </li>
          </ol>
          <div className="keep" data-rv>
            <p className="hint">Tap a campfire to skip that review.</p>
            <div className="keep-bar">
              <span>Still remembered on exam day</span>
              <div className="track" role="img" id="keepT" aria-label="Most of it">
                <i id="keep" />
              </div>
            </div>
            <p id="cSay" aria-live="polite">
              Three short reviews, and it is still there on exam day.
            </p>
            <small>An illustration of the idea, not measured data.</small>
          </div>
          <dl className="also">
            {ALSO.map((a, i) => (
              <div key={a.title} data-rv style={vars({ "--d": i })}>
                <dt>{a.title}</dt>
                <dd>{a.text}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* Ranks. The .no-xp / .yes-xp pairs switch when the root has the class has-xp. */}
        <section className="ranks" id="ranks">
          <h2 data-rv>Start as a Novice. Leave a Sage.</h2>
          <p className="lead" data-rv>
            <span className="no-xp">XP only comes from studying, so your crest shows the work you really put in.</span>
            <span className="yes-xp">
              You just earned <span data-bank>0</span> XP. This is where it puts you.
            </span>
          </p>
          <div className="rank" data-rv>
            <div className="crest" id="crest">
              <img id="crestImg" src="/home/crest0.png" width={72} height={72} alt="" />
            </div>
            <div className="rank-info" aria-live="polite">
              <p className="rk-lv" id="rkLv">
                Level 1
              </p>
              <h3 id="rkName">Novice</h3>
              <p className="rk-xp" id="rkXp" />
            </div>
            <label className="slide">
              <span>Drag to level up</span>
              <input type="range" id="lv" min={1} max={50} defaultValue={1} step={1} />
              <i className="you" id="you" aria-hidden="true" hidden>
                You
              </i>
            </label>
            <ol className="ticks" id="ticks" />
            <p className="rk-hint">
              <span className="no-xp">
                Win the <a href="#boss">boss fight above</a> and your XP shows up here.
              </span>
              <span className="yes-xp">
                That XP is from the demo and stays on this page. <Link href="/sign-up">Start studying</Link> to earn
                your own.
              </span>
            </p>
          </div>
        </section>

        <section className="end" id="start">
          <canvas
            id="night"
            role="img"
            aria-label="Night at the summit: two students and a cat sit by a fire beside the observatory, under green northern lights."
          />
          <div className="end-copy" data-rv>
            <h2>
              <span className="no-xp">See you at the summit</span>
              <span className="yes-xp">
                You earned <span data-bank>0</span> XP on this page
              </span>
            </h2>
            <p>
              <span className="no-xp">Bring one lecture PDF. Your first map is ready in minutes.</span>
              <span className="yes-xp">
                That was the demo. Create an account, bring one lecture PDF, and start earning your own.
              </span>
            </p>
            <div className="cta">
              <Link className="btn" id="endGo" href="/sign-up">
                Start studying
              </Link>
              <Link className="btn alt" href="/sign-in">
                Log in
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <span className="logo">
          <span>StudyQuest</span>
        </span>
        <nav aria-label="Footer">
          {SECTIONS.map((s) => (
            <a key={s.href} href={s.href}>
              {s.label}
            </a>
          ))}
          <a href="#top">Back to top</a>
        </nav>
      </footer>

      <PixelHomeRuntime />
    </div>
  );
}
