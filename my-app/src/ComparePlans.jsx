import { useMemo } from "react";
import { semesterLabel } from "./data";
import {
  comparePlans,
  formatCreditSummary,
  summarizeCredits,
} from "./planStats";

function CourseList({ courses, emptyText, highlight }) {
  if (!courses.length) {
    return <p className="compare-empty">{emptyText}</p>;
  }

  return (
    <ul className="compare-course-list">
      {courses.map((course) => (
        <li
          key={course.id}
          className={
            highlight?.has(course.id) ? "compare-course diff" : "compare-course"
          }
        >
          <span className="course-code">{course.code}</span>
          <span className="planned-course-title">{course.title}</span>
          <span className="credit-hours">
            {course.creditHours
              ? `${course.creditHours} credits`
              : "Credits unavailable"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ComparePlans({ planA, planB, onBack }) {
  const comparison = useMemo(() => comparePlans(planA, planB), [planA, planB]);

  const onlyAIds = useMemo(
    () => new Set(comparison.onlyInA.map((item) => item.course.id)),
    [comparison.onlyInA]
  );
  const onlyBIds = useMemo(
    () => new Set(comparison.onlyInB.map((item) => item.course.id)),
    [comparison.onlyInB]
  );
  const movedIds = useMemo(
    () => new Set(comparison.moved.map((item) => item.course.id)),
    [comparison.moved]
  );

  const semesterIds = planA.semesters.map((semester) => semester.id);

  return (
    <main className="coursecraft">
      <section className="page-heading">
        <p className="eyebrow">UNIVERSITY OF ILLINOIS</p>
        <h1>Compare Plans</h1>
        <p className="subtitle">
          Side-by-side comparison of two saved academic plans.
        </p>
        <button type="button" className="details-button" onClick={onBack}>
          Back to Planner
        </button>
      </section>

      <section className="compare-summary-grid">
        <article className="compare-summary-card">
          <h2>{planA.name}</h2>
          <p>{comparison.totalsA.courseCount} courses</p>
          <p>{formatCreditSummary(comparison.totalsA.credits)}</p>
          <p>
            {comparison.totalsA.nonEmptySemesters} semester
            {comparison.totalsA.nonEmptySemesters === 1 ? "" : "s"} with courses
          </p>
        </article>
        <article className="compare-summary-card">
          <h2>{planB.name}</h2>
          <p>{comparison.totalsB.courseCount} courses</p>
          <p>{formatCreditSummary(comparison.totalsB.credits)}</p>
          <p>
            {comparison.totalsB.nonEmptySemesters} semester
            {comparison.totalsB.nonEmptySemesters === 1 ? "" : "s"} with courses
          </p>
        </article>
      </section>

      <section className="compare-diff-panel">
        <h2>Differences</h2>
        <div className="compare-diff-columns">
          <div>
            <h3>Only in {planA.name}</h3>
            <CourseList
              courses={comparison.onlyInA.map((item) => item.course)}
              emptyText="No unique courses."
            />
          </div>
          <div>
            <h3>Only in {planB.name}</h3>
            <CourseList
              courses={comparison.onlyInB.map((item) => item.course)}
              emptyText="No unique courses."
            />
          </div>
        </div>
        <div className="compare-moved">
          <h3>Moved between semesters</h3>
          {comparison.moved.length === 0 ? (
            <p className="compare-empty">No moved courses.</p>
          ) : (
            <ul className="compare-course-list">
              {comparison.moved.map((item) => (
                <li key={item.course.id} className="compare-course diff">
                  <span className="course-code">{item.course.code}</span>
                  <span>
                    {item.from} → {item.to}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="compare-table-wrap">
        <table className="compare-table">
          <thead>
            <tr>
              <th>Semester</th>
              <th>{planA.name}</th>
              <th>{planB.name}</th>
            </tr>
          </thead>
          <tbody>
            {semesterIds.map((semesterId) => {
              const left = planA.semesters.find((item) => item.id === semesterId);
              const right = planB.semesters.find((item) => item.id === semesterId);
              const leftCredits = summarizeCredits(left?.courses || []);
              const rightCredits = summarizeCredits(right?.courses || []);
              const leftHighlight = new Set(
                [...onlyAIds, ...movedIds].filter((id) =>
                  (left?.courses || []).some((course) => course.id === id)
                )
              );
              const rightHighlight = new Set(
                [...onlyBIds, ...movedIds].filter((id) =>
                  (right?.courses || []).some((course) => course.id === id)
                )
              );

              return (
                <tr key={semesterId}>
                  <th scope="row">{left ? semesterLabel(left) : semesterId}</th>
                  <td>
                    <p className="compare-semester-credits">
                      {formatCreditSummary(leftCredits)}
                    </p>
                    <CourseList
                      courses={left?.courses || []}
                      emptyText="Empty"
                      highlight={leftHighlight}
                    />
                  </td>
                  <td>
                    <p className="compare-semester-credits">
                      {formatCreditSummary(rightCredits)}
                    </p>
                    <CourseList
                      courses={right?.courses || []}
                      emptyText="Empty"
                      highlight={rightHighlight}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </main>
  );
}

export default ComparePlans;
