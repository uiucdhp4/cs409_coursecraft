export function parseCreditHours(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = parseFloat(String(value));
  return Number.isFinite(parsed) ? parsed : null;
}

export function sumCreditHours(courses) {
  return (courses || []).reduce((total, course) => {
    const value = parseCreditHours(course.creditHours);
    return total + (value === null ? 0 : value);
  }, 0);
}

export function summarizeCredits(courses) {
  let known = 0;
  let unknown = 0;

  for (const course of courses || []) {
    const value = parseCreditHours(course.creditHours);
    if (value === null) unknown += 1;
    else known += value;
  }

  return { known, unknown };
}

export function formatCreditSummary({ known, unknown }) {
  const knownLabel = `${known} credit${known === 1 ? "" : "s"}`;
  if (!unknown) return knownLabel;
  return `${knownLabel} (${unknown} unknown/variable)`;
}

export function getPlanTotals(plan) {
  const courses = (plan?.semesters || []).flatMap((semester) => semester.courses || []);
  const credits = summarizeCredits(courses);
  const nonEmptySemesters = (plan?.semesters || []).filter(
    (semester) => (semester.courses || []).length > 0
  ).length;

  return {
    courseCount: courses.length,
    credits,
    nonEmptySemesters,
  };
}

export function comparePlans(planA, planB) {
  const mapFor = (plan) => {
    const byCourse = new Map();
    for (const semester of plan?.semesters || []) {
      for (const course of semester.courses || []) {
        byCourse.set(course.id, {
          course,
          semesterId: semester.id,
          semesterLabel: `${semester.academicYear} · ${semester.term}`,
        });
      }
    }
    return byCourse;
  };

  const aMap = mapFor(planA);
  const bMap = mapFor(planB);
  const allIds = new Set([...aMap.keys(), ...bMap.keys()]);

  const onlyInA = [];
  const onlyInB = [];
  const moved = [];
  const shared = [];

  for (const id of allIds) {
    const left = aMap.get(id);
    const right = bMap.get(id);

    if (left && !right) {
      onlyInA.push(left);
    } else if (!left && right) {
      onlyInB.push(right);
    } else if (left.semesterId !== right.semesterId) {
      moved.push({
        course: left.course,
        from: left.semesterLabel,
        to: right.semesterLabel,
      });
    } else {
      shared.push(left);
    }
  }

  const sortByCode = (items) =>
    items.sort((a, b) =>
      (a.course?.code || a.code || "").localeCompare(b.course?.code || b.code || "", undefined, {
        numeric: true,
      })
    );

  return {
    onlyInA: sortByCode(onlyInA),
    onlyInB: sortByCode(onlyInB),
    moved: moved.sort((a, b) => a.course.code.localeCompare(b.course.code, undefined, { numeric: true })),
    shared: sortByCode(shared),
    totalsA: getPlanTotals(planA),
    totalsB: getPlanTotals(planB),
  };
}
