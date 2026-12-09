const EMPTY_SEMESTERS = [
  { id: "freshman-fall", academicYear: "Freshman", term: "Fall", courses: [] },
  {
    id: "freshman-spring",
    academicYear: "Freshman",
    term: "Spring",
    courses: [],
  },
  {
    id: "sophomore-fall",
    academicYear: "Sophomore",
    term: "Fall",
    courses: [],
  },
  {
    id: "sophomore-spring",
    academicYear: "Sophomore",
    term: "Spring",
    courses: [],
  },
  { id: "junior-fall", academicYear: "Junior", term: "Fall", courses: [] },
  { id: "junior-spring", academicYear: "Junior", term: "Spring", courses: [] },
  { id: "senior-fall", academicYear: "Senior", term: "Fall", courses: [] },
  { id: "senior-spring", academicYear: "Senior", term: "Spring", courses: [] },
];

export function getEmptySemesters() {
  return EMPTY_SEMESTERS.map((semester) => ({
    ...semester,
    courses: [],
  }));
}

function isValidCourse(course) {
  return (
    course &&
    typeof course === "object" &&
    typeof course.id === "string" &&
    course.id.trim() &&
    typeof course.code === "string" &&
    course.code.trim() &&
    typeof course.title === "string" &&
    course.title.trim()
  );
}

export function isValidPlanPayload(payload) {
  return (
    payload &&
    typeof payload === "object" &&
    Array.isArray(payload.semesters) &&
    payload.semesters.length === 8 &&
    payload.semesters.every(
      (semester) =>
        semester &&
        typeof semester.id === "string" &&
        semester.id.trim() &&
        typeof semester.academicYear === "string" &&
        semester.academicYear.trim() &&
        typeof semester.term === "string" &&
        semester.term.trim() &&
        Array.isArray(semester.courses) &&
        semester.courses.every(isValidCourse)
    )
  );
}

export function sanitizePlanPayload(payload) {
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim().slice(0, 120)
      : "My Academic Plan";

  const semesters = payload.semesters.map((semester) => ({
    id: semester.id.trim(),
    academicYear: semester.academicYear.trim(),
    term: semester.term.trim(),
    courses: semester.courses.map((course) => ({
      id: course.id.trim(),
      code: course.code.trim(),
      title: course.title.trim(),
      creditHours:
        course.creditHours === undefined || course.creditHours === null
          ? ""
          : String(course.creditHours).slice(0, 40),
    })),
  }));

  return { name, semesters };
}

export function serializePlan(planDoc) {
  return {
    id: planDoc._id.toString(),
    name: planDoc.name,
    semesters: planDoc.semesters.map((semester) => ({
      id: semester.id,
      academicYear: semester.academicYear,
      term: semester.term,
      courses: semester.courses.map((course) => ({
        id: course.id,
        code: course.code,
        title: course.title,
        creditHours: course.creditHours || "",
      })),
    })),
    updatedAt: planDoc.updatedAt,
  };
}
