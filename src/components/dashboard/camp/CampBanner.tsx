/* eslint-disable @next/next/no-img-element -- pixel art must not be resampled */
import Link from "next/link";
import { getLevelTitle } from "@/lib/xp";
import { crestSrc, plural, whenInDays } from "@/lib/camp";
import { contentDir } from "@/lib/utils";
import type { UpcomingExam } from "@/lib/todays-quest";

const fmt = (n: number) => n.toLocaleString("en-US");

interface CampBannerProps {
  name: string;
  level: number;
  xp: { current: number; needed: number; percentage: number };
  streak: number;
  freezes: number;
  exam: UpcomingExam | null;
  /** Topics on the climb: the exam course when there is one, otherwise every course. */
  climb: { mastered: number; total: number };
}

/**
 * The top of the dashboard: the camp scene with the student's identity on it.
 * The scene is drawn by ./runtime into the canvas here; each caption names the
 * number one part of the picture shows, so the page also reads without it.
 */
export default function CampBanner({ name, level, xp, streak, freezes, exam, climb }: CampBannerProps) {
  return (
    <section className="camp" aria-label="Your camp">
      <div className="camp-scene">
        <canvas aria-hidden />
      </div>

      <div className="camp-caps">
        <span className="cap cap-fire" data-cap="streak">
          {streak > 0 ? `${streak}-day streak` : "No streak yet"}
        </span>
        {freezes > 0 && (
          <span className="cap cap-wood" data-cap="freeze">
            {plural(freezes, "streak freeze")}
          </span>
        )}
        {exam && (
          <Link className="cap cap-exam" data-cap="exam" href={`/dashboard/courses/${exam.courseId}`}>
            <span>
              <bdi>{exam.label}</bdi> {whenInDays(exam.daysLeft)}
            </span>
          </Link>
        )}
        {climb.total > 0 && (
          <span className="cap cap-climb" data-cap="climb">
            {climb.mastered} of {plural(climb.total, "topic")} mastered
          </span>
        )}
      </div>

      <div className="wrap camp-over">
        <div className="me board" data-me>
          <img src={crestSrc(level)} width={72} height={72} alt="" />
          <div className="me-text">
            <div>
              <h1 dir={contentDir(name)}>{name}</h1>
              <p className="me-rank">
                {getLevelTitle(level)} · Level {level}
              </p>
            </div>
            <div>
              <div className="track" role="img" aria-label={`Progress to level ${level + 1}: ${xp.percentage}%`}>
                <i style={{ width: `${Math.max(0, Math.min(100, xp.percentage))}%` }} />
              </div>
              <p className="me-xp">
                <span>
                  {fmt(xp.current)} / {fmt(xp.needed)} XP
                </span>
                <span className="me-next">
                  {fmt(Math.max(0, xp.needed - xp.current))} XP to level {level + 1}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
