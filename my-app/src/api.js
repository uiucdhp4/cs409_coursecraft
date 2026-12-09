
const API_BASE = "/api/course-explorer";
export async function fetchSubjects(year = "2026", term = "fall", signal, onStale) {
  const xml = await fetchXML(`catalog/${year}/${term}`, signal, "", onStale);
  return Array.from(xml.querySelectorAll("subjects > subject"))
    .map((element) => ({ id: element.getAttribute("id"), name: element.textContent.trim() }))
    .filter((subject) => subject.id);
}

async function fetchXML(path, signal, query = "", onStale) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetchXMLOnce(path, signal, query, onStale);
    } catch (error) {
      if (signal?.aborted || attempt === 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

async function fetchXMLOnce(path, signal, query, onStale) {
  const timeout = AbortSignal.timeout(120000);
  const response = await fetch(`${API_BASE}/${path}.xml${query}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });

  if (response.status !== 200 || !response.headers.get("content-type")?.includes("xml")) {
    let message = "Course information is temporarily unavailable. Please try again shortly.";
    if (response.headers.get("content-type")?.includes("application/json")) {
      const data = await response.json().catch(() => null);
      if (typeof data?.error === "string") message = data.error;
    }
    throw new Error(message);
  }

  if (response.headers.get("X-Course-Data-Stale") === "true") onStale?.(response.headers.get("X-Course-Data-Fetched-At"));

  const xmlText = await response.text();
  const xml = new DOMParser().parseFromString(
    xmlText,
    "application/xml"
  );

  if (xml.querySelector("parsererror")) {
    throw new Error("Could not read course data.");
  }

  return xml;
}

function getText(element, selectors) {
  for (const selector of selectors) {
    const value = element.querySelector(selector)?.textContent?.trim();

    if (value) {
      return value;
    }
  }

  return "";
}

function parseCourse(element, subject) {
  const rawNumber =
    element.getAttribute("id") ||
    getText(element, ["courseNumber", "number"]);
  const number = rawNumber?.replace(new RegExp(`^${subject}\\s+`, "i"), "");

  const title = getText(element, ["label", "title", "name"]) || element.textContent?.trim();

  const description = getText(element, ["description"]);

  const creditHours = getText(element, [
    "creditHours",
    "credit-hours",
  ]);

  if (!number) {
    return null;
  }

  return {
    id: `${subject}-${number}`,
    subject,
    number,
    code: `${subject} ${number}`,
    title: title || `${subject} ${number}`,
    description,
    creditHours,
    detailsLoaded: element.localName === "cascadingCourse",
  };
}

// Subject lists contain titles; the course endpoint contains full details.
export async function fetchCourseDetails(course, year = "2026", term = "fall") {
  const xml = await fetchXML(`catalog/${year}/${term}/${encodeURIComponent(course.subject)}/${encodeURIComponent(course.number)}`);
  const root = xml.documentElement;
  return {
    ...course,
    title: getText(root, ["label"]) || course.title,
    description: getText(root, ["description"]),
    creditHours: getText(root, ["creditHours", "credit-hours"]),
    detailsLoaded: true,
  };
}

const DETAIL_CONCURRENCY = 4;
const detailCache = new Map();
const detailInflight = new Map();
const detailQueue = [];
let activeDetailFetches = 0;

function pumpDetailQueue() {
  while (activeDetailFetches < DETAIL_CONCURRENCY && detailQueue.length > 0) {
    const job = detailQueue.shift();
    activeDetailFetches += 1;

    fetchCourseDetails(job.course, job.year, job.term)
      .then((details) => {
        detailCache.set(job.course.id, details);
        job.resolve(details);
      })
      .catch(job.reject)
      .finally(() => {
        activeDetailFetches -= 1;
        detailInflight.delete(job.course.id);
        pumpDetailQueue();
      });
  }
}

// Cached, concurrency-limited detail fetch for View course / Add to Plan.
export function getCourseDetails(course, year = "2026", term = "fall") {
  if (course?.detailsLoaded) {
    detailCache.set(course.id, course);
    return Promise.resolve(course);
  }

  const cached = detailCache.get(course.id);
  if (cached) return Promise.resolve(cached);

  const inflight = detailInflight.get(course.id);
  if (inflight) return inflight;

  const promise = new Promise((resolve, reject) => {
    detailQueue.push({ course, year, term, resolve, reject });
    pumpDetailQueue();
  });

  detailInflight.set(course.id, promise);
  return promise;
}

// Fetch all courses for one subject in a given catalog term.
export async function fetchSubjectCourses(
  subject,
  year = "2026",
  term = "fall",
  signal,
  onStale
) {
  const xml = await fetchXML(
    `catalog/${year}/${term}/${subject}`, signal, "?mode=cascade", onStale
  );

  const courseElements = Array.from(
    xml.getElementsByTagName("cascadingCourse")
  );

  if (!xml.querySelector("cascadingCourses")) throw new Error(`No course data for ${subject}.`);
  return courseElements
    .map((element) => parseCourse(element, subject))
    .filter(Boolean);
}

// Bound concurrent requests so the complete catalog does not overwhelm the API.
export async function fetchAllCourses(
  year = "2026",
  term = "fall",
  { onSubjects, onBatch, onStale, signal } = {}
) {
  const subjects = await fetchSubjects(year, term, signal, onStale);
  if (!subjects.length) throw new Error("No departments were returned by UIUC.");
  onSubjects?.(subjects);
  const courses = [];
  const failedSubjects = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, subjects.length) }, async () => {
    while (!signal?.aborted && next < subjects.length) {
      const subject = subjects[next++];
      try {
        const batch = await fetchSubjectCourses(subject.id, year, term, signal, onStale);
        courses.push(...batch);
        onBatch?.(batch);
      } catch {
        if (!signal?.aborted) failedSubjects.push(subject.id);
      }
    }
  }));

  if (signal?.aborted) throw new DOMException("Catalog loading cancelled", "AbortError");
  if (courses.length === 0) {
    throw new Error(
      "Could not load courses. Please try again later."
    );
  }

  courses.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  return { subjects, courses, failedSubjects };
}
