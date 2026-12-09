import mongoose from "mongoose";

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

export function cloneSemesters(semesters) {
  return (semesters || []).map((semester) => ({
    id: semester.id,
    academicYear: semester.academicYear,
    term: semester.term,
    courses: (semester.courses || []).map((course) => ({
      id: course.id,
      code: course.code,
      title: course.title,
      creditHours: course.creditHours || "",
    })),
  }));
}

export function isValidObjectId(value) {
  return (
    typeof value === "string" &&
    mongoose.Types.ObjectId.isValid(value) &&
    String(new mongoose.Types.ObjectId(value)) === value
  );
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

export function sanitizePlanName(name, fallback = "My Academic Plan") {
  if (typeof name === "string" && name.trim()) {
    return name.trim().slice(0, 120);
  }
  return fallback;
}

export function sanitizePlanPayload(payload) {
  const name = sanitizePlanName(payload?.name);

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
    createdAt: planDoc.createdAt,
    updatedAt: planDoc.updatedAt,
  };
}

export function serializePlanSummary(planDoc) {
  const courseCount = (planDoc.semesters || []).reduce(
    (total, semester) => total + (semester.courses?.length || 0),
    0
  );

  return {
    id: planDoc._id.toString(),
    name: planDoc.name,
    courseCount,
    createdAt: planDoc.createdAt,
    updatedAt: planDoc.updatedAt,
  };
}
