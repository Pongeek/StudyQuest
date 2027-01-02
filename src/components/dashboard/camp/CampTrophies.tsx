/* eslint-disable @next/next/no-img-element -- pixel art must not be resampled */
import Link from "next/link";
import { categoryForSlug } from "@/lib/achievement-categories";

export interface CampTrophy {
  id: string;
  slug: string;
  name: string;
  description: string;
  earnedAt: string | null;
}

/** The three latest achievements. The icon shows the category; the full case is on the profile. */
export default function CampTrophies({ trophies }: { trophies: CampTrophy[] }) {
  return (
    <section aria-labelledby="trophies-heading">
      <div className="sec-head">
        <h2 id="trophies-heading">Trophies</h2>
        <Link className="sec-link" href="/dashboard/profile">
          All trophies
        </Link>
      </div>
      {trophies.length > 0 ? (
        <ul className="trophy-grid">
          {trophies.map((trophy) => (
            <li key={trophy.id} className="trophy board">
              <span className="trophy-ico">
                <img src={`/app/trophy-${categoryForSlug(trophy.slug)}.png`} width={48} height={48} alt="" />
              </span>
              <div>
                <h3>{trophy.name}</h3>
                <p className="dim">{trophy.description}</p>
                {trophy.earnedAt && (
                  <span className="tag gold">
                    Earned{" "}
                    {new Date(trophy.earnedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="trophy-none board">
          <span className="trophy-ico">
            <img src="/app/trophy-mastery.png" width={48} height={48} alt="" />
          </span>
          <p className="dim">Finish a quest to earn your first trophy.</p>
        </div>
      )}
    </section>
  );
}
