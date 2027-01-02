import Link from "next/link";

/**
 * The dashboard before the first course: the camp is set up, and the one
 * thing to do is upload a lecture.
 */
export default function CampFirst() {
  return (
    <section className="first paper" aria-labelledby="first-quest-heading">
      <div>
        <h2 id="first-quest-heading">Your first quest awaits</h2>
        <p className="first-lead">
          Upload any study PDF and StudyQuest turns it into topics, quizzes and a boss for every chapter.
        </p>
      </div>
      <ol className="first-steps">
        <li>
          <span>Step 1</span>
          <b>Upload</b>
          <p>A textbook chapter, lecture slides or a study guide.</p>
        </li>
        <li>
          <span>Step 2</span>
          <b>The trail is drawn</b>
          <p>Topics and questions are written from your PDF.</p>
        </li>
        <li>
          <span>Step 3</span>
          <b>Set out</b>
          <p>Earn XP, master topics and beat each chapter&apos;s boss.</p>
        </li>
      </ol>
      <div className="first-foot">
        <Link href="/dashboard/courses/new" className="btn">
          Upload your first course
        </Link>
        <p>100 pages or fewer per upload works best.</p>
      </div>
    </section>
  );
}
