import { useEffect, useMemo, useRef, useState } from "react";
import { fetchAllCourses, fetchCourseDetails } from "./api";
import { fetchCurrentPlan, saveCurrentPlan } from "./apiClient";
import { logout, subscribeToAuthChanges } from "./auth";
import { getEmptyPlan, semesterLabel } from "./data";
import { normalizePlan, toPlanCourse } from "./planStorage";
import AddToPlanModal from "./AddToPlanModal";
import Login from "./Login";
import Planner from "./Planner";
import "./App.css";

function AppHeader({ currentPage, onNavigate, onLogout, userEmail }) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <span className="brand-icon">C</span>
          <span>
            Course<span className="brand-accent">Craft</span>
          </span>
        </div>

        <nav className="main-nav" aria-label="Primary">
          <button
            type="button"
            className={
              currentPage === "explorer" ? "nav-link active" : "nav-link"
            }
            onClick={() => onNavigate("explorer")}
          >
            Course Explorer
          </button>
          <button
            type="button"
            className={
              currentPage === "planner" ? "nav-link active" : "nav-link"
            }
            onClick={() => onNavigate("planner")}
          >
            My Planner
          </button>
        </nav>
      </div>

      <div className="topbar-actions">
        {userEmail && <span className="user-email">{userEmail}</span>}
        <span className="term-label">UIUC · Fall 2026</span>
        <button type="button" className="logout-button" onClick={onLogout}>
          Logout
        </button>
      </div>
    </header>
  );
}

function CourseExplorer({ onOpenAddToPlan, targetSemesterLabel }) {
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [failedSubjects, setFailedSubjects] = useState([]);
  const [descriptionProgress, setDescriptionProgress] = useState(null);
  const [visibleCount, setVisibleCount] = useState(60);
  const cancelSearchRef = useRef(false);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailCourse, setDetailCourse] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  async function showDetails(course) {
    setDetailCourse(course);
    setDetailError("");
    setDetailLoading(true);
    try {
      const details = await fetchCourseDetails(course);
      setDetailCourse(details);
      setCourses((current) => current.map((item) => item.id === course.id ? details : item));
    } catch {
      setDetailError("Course details could not be loaded. Please try again.");
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function loadCourses() {
      try {
        setLoading(true);
        setError("");

        const data = await fetchAllCourses("2026", "fall", {
          signal: controller.signal,
          onSubjects: (items) => { if (active) setSubjects(items); },
          onBatch: (items) => { if (active) setCourses((current) => [...current, ...items]); },
        });
        if (active) {
          setCourses((current) => {
            const details = new Map(current.filter((course) => course.detailsLoaded).map((course) => [course.id, course]));
            return data.courses.map((course) => details.get(course.id) || course);
          });
          setFailedSubjects(data.failedSubjects);
        }
      } catch (err) {
        if (active) setError(err.message || "Something went wrong.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCourses();
    return () => { active = false; controller.abort(); cancelSearchRef.current = true; };
  }, []);

  async function searchDescriptions() {
    cancelSearchRef.current = false;
    const pending = courses.filter((course) => !course.detailsLoaded);
    let next = 0;
    let completed = 0;
    let failed = 0;
    setDescriptionProgress({ completed, total: pending.length, failed, running: true });
    await Promise.all(Array.from({ length: Math.min(8, pending.length) }, async () => {
      while (!cancelSearchRef.current && next < pending.length) {
        const course = pending[next++];
        try {
          const details = await fetchCourseDetails(course);
          if (cancelSearchRef.current) return;
          setCourses((current) => current.map((item) => item.id === course.id ? details : item));
        } catch {
          failed++;
        }
        completed++;
        if (!cancelSearchRef.current) setDescriptionProgress({ completed, total: pending.length, failed, running: true });
      }
    }));
    if (!cancelSearchRef.current) setDescriptionProgress({ completed, total: pending.length, failed, running: false });
  }

  const filteredCourses = useMemo(() => {
    const query = search.toLowerCase().trim();

    return courses.filter((course) => {
      const matchesSubject = subject === "ALL" || course.subject === subject;

      const matchesSearch =
        !query ||
        course.code.toLowerCase().includes(query) ||
        course.title.toLowerCase().includes(query) ||
        course.description.toLowerCase().includes(query);

      return matchesSubject && matchesSearch;
    });
  }, [courses, search, subject]);

  return (
    <main className="coursecraft">
      <section className="page-heading">
        <p className="eyebrow">UNIVERSITY OF ILLINOIS</p>
        <h1>Course Explorer</h1>
        <p className="subtitle">
          Find courses and start building your academic plan.
        </p>
        {targetSemesterLabel && (
          <p className="target-semester-banner">
            Adding courses to <strong>{targetSemesterLabel}</strong>. Choose a
            course and click Add to Plan.
          </p>
        )}
      </section>

      <section className="search-section">
        <input
          type="text"
          placeholder="Search by course code, title, or keyword..."
          value={search}
          onChange={(event) => { setSearch(event.target.value); setVisibleCount(60); }}
        />

        <select
          value={subject}
          onChange={(event) => { setSubject(event.target.value); setVisibleCount(60); }}
        >
          <option value="ALL">All departments</option>
          {subjects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id} — {item.name}
            </option>
          ))}
        </select>
      </section>

      {!loading && !error && <p className="status-message">
        Search covers course codes and titles. To include descriptions, load course details across the catalog; this may take time.
        {" "}<button type="button" disabled={descriptionProgress?.running || courses.every((course) => course.detailsLoaded)} onClick={searchDescriptions}>Search descriptions</button>
        {descriptionProgress && <> {descriptionProgress.completed} of {descriptionProgress.total} checked{descriptionProgress.failed ? `; ${descriptionProgress.failed} could not be loaded` : ""}{descriptionProgress.running ? "…" : "."}</>}
      </p>}
      {failedSubjects.length > 0 && <p className="error-message">Some departments could not be loaded: {failedSubjects.join(", ")}. Reload to try again.</p>}

      <div className="results-heading">
        <h2>Available Courses</h2>
        {!error && (
          <span>{filteredCourses.length} courses found</span>
        )}
      </div>

      {loading && (
        <p className="status-message">Loading more departments from UIUC...</p>
      )}

      {error && (
        <div className="error-message">
          <p>{error}</p>
          <button onClick={() => window.location.reload()}>Try again</button>
        </div>
      )}

      {!loading && !error && filteredCourses.length === 0 && (
        <p className="status-message">No courses match your search.</p>
      )}

      <section className="course-grid">
        {filteredCourses.slice(0, visibleCount).map((course) => (
          <article className="course-card" key={course.id}>
            <div className="course-card-top">
              <span className="course-code">{course.code}</span>
              <span className="credit-hours">
                {course.detailsLoaded ? (course.creditHours || "Credits unavailable") : "View course for credits"}
              </span>
            </div>

            <h3>{course.title}</h3>

            <p className="course-description">
              {course.detailsLoaded ? (course.description || "No description available.") : "View course for description."}
            </p>

            <div className="course-card-actions">
              <button
                className="details-button"
                onClick={() => showDetails(course)}
              >
                View course
              </button>
              <button
                type="button"
                className="add-to-plan-button"
                onClick={async () => {
                  try {
                    const details = await fetchCourseDetails(course);
                    setCourses((current) => current.map((item) => item.id === course.id ? details : item));
                    onOpenAddToPlan(details);
                  } catch {
                    setDetailCourse(course);
                    setDetailError("Course details could not be loaded. Please try again.");
                  }
                }}
              >
                Add to Plan
              </button>
            </div>
          </article>
        ))}
      </section>
      {visibleCount < filteredCourses.length && <button type="button" onClick={() => setVisibleCount((count) => count + 60)}>Show more courses</button>}
      {detailCourse && (
        <div className="modal-backdrop" role="presentation" onClick={() => setDetailCourse(null)}>
          <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="course-detail-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="course-detail-title">{detailCourse.code}: {detailCourse.title}</h2>
            {detailLoading ? <p>Loading course details...</p> : detailError ? <p className="modal-error">{detailError}</p> : <>
              <p>{detailCourse.creditHours || "Credit hours unavailable"}</p>
              <p>{detailCourse.description || "No description available."}</p>
            </>}
            <div className="modal-actions"><button type="button" className="modal-cancel" onClick={() => setDetailCourse(null)}>Close</button></div>
          </div>
        </div>
      )}
    </main>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState("explorer");
  const [plan, setPlan] = useState(() => getEmptyPlan());
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState("");
  const [planReady, setPlanReady] = useState(false);
  const [courseToAdd, setCourseToAdd] = useState(null);
  const [preselectedSemesterId, setPreselectedSemesterId] = useState(null);
  const [toast, setToast] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveStatus, setSaveStatus] = useState("saved");
  const [saveRetry, setSaveRetry] = useState(0);

  const activeUidRef = useRef(null);
  const saveSequenceRef = useRef(0);
  const skipNextSaveRef = useRef(false);
  const saveQueueRef = useRef(Promise.resolve());

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((nextUser) => {
      activeUidRef.current = nextUser?.uid || null;
      setUser(nextUser);
      setAuthLoading(false);

      if (!nextUser) {
        setPlan(getEmptyPlan());
        setPlanReady(false);
        setPlanLoading(false);
        setPlanError("");
        setSaveError("");
        setSaveStatus("saved");
        setCurrentPage("explorer");
        setCourseToAdd(null);
        setPreselectedSemesterId(null);
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    const uid = user.uid;
    let cancelled = false;

    async function loadPlanForUser() {
      setPlanLoading(true);
      setPlanReady(false);
      setPlanError("");
      setSaveError("");
      skipNextSaveRef.current = true;
      setPlan(getEmptyPlan());

      try {
        const data = await fetchCurrentPlan();
        if (cancelled || activeUidRef.current !== uid) return;

        skipNextSaveRef.current = true;
        setPlan(normalizePlan(data));
        setPlanReady(true);
      } catch (err) {
        if (cancelled || activeUidRef.current !== uid) return;
        setPlanError(err.message || "Could not load your academic plan.");
        skipNextSaveRef.current = true;
        setPlan(getEmptyPlan());
        setPlanReady(false);
      } finally {
        if (!cancelled && activeUidRef.current === uid) {
          setPlanLoading(false);
        }
      }
    }

    loadPlanForUser();

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !planReady || planLoading) return undefined;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return undefined;
    }

    const uid = user.uid;
    const sequence = ++saveSequenceRef.current;
    setSaveStatus("saving");
    setSaveError("");
    const timer = window.setTimeout(() => {
      saveQueueRef.current = saveQueueRef.current.catch(() => {}).then(async () => {
        if (activeUidRef.current !== uid) return;
        await saveCurrentPlan(plan);
        if (activeUidRef.current !== uid || sequence !== saveSequenceRef.current) {
          return;
        }
        setSaveError("");
        setSaveStatus("saved");
      }).catch((err) => {
        if (activeUidRef.current !== uid || sequence !== saveSequenceRef.current) {
          return;
        }
        setSaveError(err.message || "Could not save your academic plan.");
        setSaveStatus("error");
      });
    }, 100);

    return () => window.clearTimeout(timer);
  }, [plan, planReady, planLoading, user, saveRetry]);

  useEffect(() => {
    if (saveStatus === "saved") return undefined;
    const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveStatus]);

  useEffect(() => {
    if (!toast) return undefined;

    const timer = window.setTimeout(() => setToast(""), 2500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function handleLogout() {
    try {
      await logout();
    } catch {
      setToast("Could not log out. Please try again.");
    }
  }

  function handleNavigate(page) {
    setCurrentPage(page);
    if (page === "planner") {
      setPreselectedSemesterId(null);
    }
  }

  function handleOpenAddToPlan(course) {
    setCourseToAdd(course);
  }

  function handleConfirmAdd(semesterId) {
    if (!courseToAdd) return;

    const planCourse = toPlanCourse(courseToAdd);
    const semester = plan.semesters.find((item) => item.id === semesterId);

    setPlan((current) => ({
      ...current,
      semesters: current.semesters.map((item) => {
        if (item.id !== semesterId) return item;
        if (item.courses.some((course) => course.id === planCourse.id)) {
          return item;
        }
        return {
          ...item,
          courses: [...item.courses, planCourse],
        };
      }),
    }));

    setToast(
      `${planCourse.code} added to ${
        semester ? semesterLabel(semester) : "your plan"
      }.`
    );
    setCourseToAdd(null);
  }

  function handleRemoveCourse(courseId, semesterId) {
    setPlan((current) => ({
      ...current,
      semesters: current.semesters.map((semester) => {
        if (semester.id !== semesterId) return semester;
        return {
          ...semester,
          courses: semester.courses.filter((course) => course.id !== courseId),
        };
      }),
    }));
  }

  function handleMoveCourse(courseId, fromSemesterId, toSemesterId) {
    if (fromSemesterId === toSemesterId) return;

    const fromSemester = plan.semesters.find(
      (semester) => semester.id === fromSemesterId
    );
    const course = fromSemester?.courses.find((item) => item.id === courseId);
    if (!course) return;

    const target = plan.semesters.find(
      (semester) => semester.id === toSemesterId
    );
    if (target?.courses.some((item) => item.id === courseId)) {
      setToast(`${course.code} is already in ${semesterLabel(target)}.`);
      return;
    }

    setPlan((current) => ({
      ...current,
      semesters: current.semesters.map((semester) => {
        if (semester.id === fromSemesterId) {
          return {
            ...semester,
            courses: semester.courses.filter((item) => item.id !== courseId),
          };
        }
        if (semester.id === toSemesterId) {
          return {
            ...semester,
            courses: [...semester.courses, course],
          };
        }
        return semester;
      }),
    }));

    setToast(
      `${course.code} moved to ${
        target ? semesterLabel(target) : "another semester"
      }.`
    );
  }

  function handleAddCourseForSemester(semesterId) {
    setPreselectedSemesterId(semesterId);
    setCurrentPage("explorer");
  }

  if (authLoading) {
    return (
      <main className="login-page">
        <div className="login-panel">
          <div className="login-brand">
            <span className="brand-icon">C</span>
            <span>
              Course<span className="brand-accent">Craft</span>
            </span>
          </div>
          <p className="status-message">Checking authentication...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return <Login />;
  }

  if (planLoading) {
    return (
      <main className="login-page">
        <div className="login-panel">
          <div className="login-brand">
            <span className="brand-icon">C</span>
            <span>
              Course<span className="brand-accent">Craft</span>
            </span>
          </div>
          <p className="status-message">Loading your academic plan...</p>
        </div>
      </main>
    );
  }

  if (planError) {
    return (
      <main className="login-page">
        <div className="login-panel">
          <div className="login-brand">
            <span className="brand-icon">C</span>
            <span>
              Course<span className="brand-accent">Craft</span>
            </span>
          </div>
          <div className="error-message">
            <p>{planError}</p>
            <button type="button" onClick={() => window.location.reload()}>
              Try again
            </button>
            <button type="button" className="logout-button" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </main>
    );
  }

  const targetSemester = plan.semesters.find(
    (semester) => semester.id === preselectedSemesterId
  );

  return (
    <div className="app-shell">
      <div className="header-wrap">
        <div className="coursecraft">
          <AppHeader
            currentPage={currentPage}
            onNavigate={handleNavigate}
            onLogout={handleLogout}
            userEmail={user.email}
          />
        </div>
      </div>

      {toast && (
        <div className="toast-message" role="status">
          {toast}
        </div>
      )}

      {saveError && (
        <div className="toast-message toast-error" role="alert">
          Could not save plan: {saveError}
          <button type="button" onClick={() => setSaveRetry((count) => count + 1)}>Retry save</button>
        </div>
      )}

      {!saveError && <p className="status-message" role="status">{saveStatus === "saving" ? "Saving plan…" : "Plan saved"}</p>}

      {currentPage === "explorer" ? (
        <CourseExplorer
          onOpenAddToPlan={handleOpenAddToPlan}
          targetSemesterLabel={
            targetSemester ? semesterLabel(targetSemester) : null
          }
        />
      ) : (
        <Planner
          plan={plan}
          onRemoveCourse={handleRemoveCourse}
          onMoveCourse={handleMoveCourse}
          onAddCourseForSemester={handleAddCourseForSemester}
        />
      )}

      {courseToAdd && (
        <AddToPlanModal
          course={courseToAdd}
          semesters={plan.semesters}
          initialSemesterId={preselectedSemesterId}
          onConfirm={handleConfirmAdd}
          onCancel={() => setCourseToAdd(null)}
        />
      )}
    </div>
  );
}

export default App;
