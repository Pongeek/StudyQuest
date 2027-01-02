/* eslint-disable @next/next/no-img-element -- pixel art must not be resampled */

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

interface CampSideProps {
  streak: number;
  studiedToday: boolean;
  freezes: number;
  topicsMastered: number;
  sessionsCompleted: number;
  totalXp: number;
}

/** Streak board and three lifetime numbers, beside today's quest. */
export default function CampSide({
  streak, studiedToday, freezes, topicsMastered, sessionsCompleted, totalXp,
}: CampSideProps) {
  const logs = Math.min(3, freezes);
  return (
    <aside className="side" aria-label="Your progress">
      <div className={streak > 0 ? "streak board" : "streak board is-cold"}>
        {/* Drawn by ./runtime: a burning fire with a streak, cold logs without. */}
        <canvas data-flame width={26} height={30} aria-hidden />
        <div>
          <span className="label">Streak</span>
          <p className="streak-days">
            <b>{streak}</b> {streak === 1 ? "day" : "days"}
          </p>
          <p>
            {studiedToday ? (
              <span className="tag green">
                <i className="tick" aria-hidden />
                Kept today
              </span>
            ) : (
              <span className="tag gold">{streak > 0 ? "Study today to keep it" : "Study today to light it"}</span>
            )}
          </p>
          <p className="streak-wood dim">
            {logs > 0 && (
              <span className="logs" aria-hidden>
                {Array.from({ length: logs }, (_, i) => (
                  <img key={i} src="/app/log.png" width={42} height={18} alt="" />
                ))}
              </span>
            )}
            {freezes > 0 ? `${plural(freezes, "freeze")} in reserve` : "No freezes in reserve"}
          </p>
        </div>
      </div>

      <div className="tiles">
        <div className="tile board">
          <span className="label">Topics mastered</span>
          <b>{topicsMastered.toLocaleString("en-US")}</b>
        </div>
        <div className="tile board">
          <span className="label">Quizzes finished</span>
          <b>{sessionsCompleted.toLocaleString("en-US")}</b>
        </div>
        <div className="tile board">
          <span className="label">Total XP</span>
          <b>{totalXp.toLocaleString("en-US")}</b>
        </div>
      </div>
    </aside>
  );
}
