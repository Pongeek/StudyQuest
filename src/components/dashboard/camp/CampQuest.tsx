import Link from "next/link";
import type { DailyActivity } from "@/lib/daily-activity";
import type { QuestStepKind, TodaysQuest, UpcomingExam } from "@/lib/todays-quest";

const CTA: Record<QuestStepKind, string> = {
  review: "Start review",
  runes: "Drill runes",
  learn: "Start topic",
  boss: "Enter arena",
};

interface CampQuestProps {
  quest: TodaysQuest;
  activity: DailyActivity;
  streak: number;
  /** Studied yesterday but not yet today. */
  streakAtRisk: boolean;
  /** Where to send the student when there is nothing to do. */
  fallbackHref: string;
  /** False while the first upload is still being read. */
  hasTopics: boolean;
}

/**
 * Today's quest as a parchment scroll: the dashboard's one main action.
 * lib/todays-quest.ts decides the steps; this only draws them.
 */
export default function CampQuest({ quest, activity, streak, streakAtRisk, fallbackHref, hasTopics }: CampQuestProps) {
  const { steps, next, minutesLeft, exam, extras } = quest;
  const doneCount = steps.filter((s) => s.done).length;
  const complete = steps.length > 0 && !next;

  const summary = next
    ? doneCount === 0
      ? `${steps.length} ${steps.length === 1 ? "step" : "steps"} · about ${minutesLeft} min`
      : `${doneCount} of ${steps.length} done · about ${minutesLeft} min left`
    : complete
      ? `${doneCount} of ${steps.length} done · all set for today`
      : hasTopics
        ? "Everything is mastered"
        : "Your first quest is on its way";

  return (
    <section className="quest paper" aria-labelledby="todays-quest-heading">
      <header className="quest-head">
        <div>
          <h2 id="todays-quest-heading">Today&apos;s quest</h2>
          <p className="quest-sum">{summary}</p>
        </div>
        {complete && <p className="stamp">Quest complete</p>}
      </header>

      {(streakAtRisk || exam) && (
        <div className="quest-notes">
          {streakAtRisk && (
            <p className="quest-note">
              <i className="ico-fire" aria-hidden />
              Finish one step today to keep your {streak}-day streak
            </p>
          )}
          {exam && <ExamNote exam={exam} />}
        </div>
      )}

      {steps.length > 0 ? (
        <ol className="steps">
          {steps.map((step) => (
            <li key={step.kind} className={step.done ? "is-done" : undefined}>
              <Link
                href={step.href}
                className={step === next ? "step is-next" : "step"}
                aria-current={step === next ? "step" : undefined}
              >
                <span className="box" aria-hidden />
                <span className="step-text">
                  <span>
                    <b>{step.label}</b>{" "}
                    {step.subject && (
                      <span className="step-subject">
                        <bdi>{step.subject}</bdi>
                      </span>
                    )}
                    {step.done && <span className="sr"> (done)</span>}
                  </span>
                  {step.detail && !step.done && (
                    <span className="step-detail">
                      <bdi>{step.detail}</bdi>
                    </span>
                  )}
                </span>
                {!step.done && <span className="step-min">{step.minutes} min</span>}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="quest-text">
          {hasTopics
            ? "Nothing is due today. Add a new chapter, or play any topic again."
            : "Topics appear here as soon as your PDF has been read."}
        </p>
      )}

      {complete && (
        <p className="quest-text">That is enough for today. Come back tomorrow for the next quest.</p>
      )}

      <div className="quest-foot">
        {next && (
          <Link href={next.href} className="btn quest-go">
            {CTA[next.kind]}
          </Link>
        )}
        {steps.length === 0 && (
          <Link href={fallbackHref} className="btn quest-go">
            Open course
          </Link>
        )}
        {activity.xp + activity.questions > 0 && (
          <p className="quest-today">
            Today so far: <b>+{activity.xp.toLocaleString("en-US")} XP</b>
            {activity.questions > 0 && ` · ${activity.correct} of ${activity.questions} correct`}
            {activity.minutes > 0 && ` · ${activity.minutes} min`}
          </p>
        )}
      </div>

      {extras.length > 0 && (
        <details className="more" open={complete}>
          <summary>
            <span>More training</span>
            <i aria-hidden />
          </summary>
          <ul>
            {extras.map((extra) => (
              <li key={extra.href}>
                <Link href={extra.href}>
                  <span className="more-text">
                    <b>{extra.label}</b> {extra.subject && <bdi>{extra.subject}</bdi>}
                  </span>
                  <span className="go" aria-hidden>
                    &gt;
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ExamNote({ exam }: { exam: UpcomingExam }) {
  const when =
    exam.daysLeft === 0 ? "today" : exam.daysLeft === 1 ? "tomorrow" : `in ${exam.daysLeft} days`;
  return (
    <Link href={`/dashboard/courses/${exam.courseId}`} className="quest-note">
      <i className="pin" aria-hidden />
      <span>
        <bdi>{exam.label}</bdi> {when}
        {exam.topicsLeft > 0 &&
          ` · ${exam.topicsLeft} ${exam.topicsLeft === 1 ? "topic" : "topics"} left to master`}
      </span>
    </Link>
  );
}
