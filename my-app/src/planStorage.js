import { getEmptyPlan } from "./data";

function isValidCourse(course) {
  return (
    course &&
    typeof course === "object" &&
    typeof course.id === "string" &&
    typeof course.code === "string" &&
    typeof course.title === "string"
  );
}

export function isValidPlan(plan) {
  return (
    plan &&
    typeof plan === "object" &&
    Array.isArray(plan.semesters) &&
    plan.semesters.length === 8 &&
    plan.semesters.every(
      (semester) =>
        semester &&
        typeof semester.id === "string" &&
        typeof semester.academicYear === "string" &&
        typeof semester.term === "string" &&
        Array.isArray(semester.courses) &&
        semester.courses.every(isValidCourse)
    )
  );
}

export function normalizePlan(plan) {
  if (!isValidPlan(plan)) return getEmptyPlan();

  const empty = getEmptyPlan();
  return {
    id: typeof plan.id === "string" ? plan.id : empty.id,
    name:
      typeof plan.name === "string" && plan.name.trim()
        ? plan.name.trim()
        : empty.name,
    semesters: plan.semesters.map((semester, index) => ({
      id: semester.id || empty.semesters[index].id,
      academicYear:
        semester.academicYear || empty.semesters[index].academicYear,
      term: semester.term || empty.semesters[index].term,
      courses: semester.courses.map((course) => ({
        id: course.id,
        code: course.code,
        title: course.title,
        creditHours:
          typeof course.creditHours === "string" ||
          typeof course.creditHours === "number"
            ? String(course.creditHours)
            : "",
      })),
    })),
  };
}

export function toPlanCourse(course) {
  return {
    id: course.id,
    code: course.code,
    title: course.title,
    creditHours: course.creditHours || "",
  };
}
