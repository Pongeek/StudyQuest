import Link from "next/link";
import { buildTrail, type CampCourse } from "@/lib/camp";
import { contentDir } from "@/lib/utils";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export interface CampCourseCard {
  id: string;
  /** Theme name when the course has one, otherwise its title. */
  name: string;
  /** The course's own title, shown under a theme name. */
  title: string;
  status: "ready" | "processing" | "error";
  /** Days to this course's exam, when it has a date that has not passed. */
  exam: { label: string; daysLeft: number } | null;
  /** Episodes, topics and progress; null until the course is ready. */
  curriculum: CampCourse | null;
}

/** One card per course: its trail in a strip, progress, and what comes next. */
export default function CampTrails({ courses }: { courses: CampCourseCard[] }) {
  return (
    <section aria-labelledby="trails-heading">
      <div className="sec-head">
        <h2 id="trails-heading">Your trails</h2>
        <p className="dim">{plural(courses.length, "course")}</p>
      </div>
      <div className="trail-grid">
        {courses.map((course) => (
          <TrailCard key={course.id} course={course} />
        ))}
        <Link className="trail trail-new" href="/dashboard/courses/new">
          <span className="plus" aria-hidden />
          <h3>Add a course</h3>
          <p className="dim">Upload a lecture PDF to start a new trail</p>
        </Link>
      </div>
    </section>
  );
}

function TrailCard({ course }: { course: CampCourseCard }) {
  const trail = course.curriculum ? buildTrail(course.curriculum) : null;
  const when = (days: number) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

  return (
    <Link className="trail board" href={`/dashboard/courses/${course.id}`}>
      <div className="trail-head">
        <h3 dir={contentDir(course.name)}>{course.name}</h3>
        {course.title !== course.name && (
          <p className="trail-sub" dir={contentDir(course.title)}>
            {course.title}
          </p>
        )}
        <div className="trail-tags">
          {course.status === "processing" && <span className="tag teal">Being drawn</span>}
          {course.status === "error" && <span className="tag red">Could not be read</span>}
          {course.exam && (
            <span className="tag gold">
              <bdi>{course.exam.label}</bdi> {when(course.exam.daysLeft)}
            </span>
          )}
          {trail?.drawingChapter != null && (
            <span className="tag teal">Chapter {trail.drawingChapter} is being drawn</span>
          )}
        </div>
      </div>

      {trail && trail.items.length > 0 ? (
        <>
          <div className="trail-strip">
            {/* Drawn by ./runtime from this data. The text below says the same. */}
            <canvas data-trail={JSON.stringify({ items: trail.items, rtl: trail.rtl })} aria-hidden />
          </div>
          <div className="trail-prog">
            <span>
              {trail.mastered} of {plural(trail.total, "topic")} mastered
            </span>
            <div className="track teal" aria-hidden>
              <i style={{ width: `${trail.total ? (trail.mastered / trail.total) * 100 : 0}%` }} />
            </div>
          </div>
          <p className="trail-next">
            {trail.nextTitle ? (
              <>
                <span className="dim">Next: </span>
                <bdi dir={contentDir(trail.nextTitle)}>{trail.nextTitle}</bdi>
              </>
            ) : (
              <span className="dim">Every topic is mastered</span>
            )}
          </p>
        </>
      ) : (
        <>
          <div className="trail-strip is-blank" aria-hidden />
          <p className="trail-next dim">
            {course.status === "processing"
              ? "Your PDF is being read. The trail appears here when it is ready."
              : course.status === "error"
                ? "Open the course to see what went wrong."
                : "No topics yet. Add a chapter to start this trail."}
          </p>
        </>
      )}
      <span className="trail-open" aria-hidden>
        Open the map
      </span>
    </Link>
  );
}
