import { useEffect, useMemo, useRef, useState } from "react";
import { fetchAllCourses, getCourseDetails } from "./api";
import {
  createPlan,
  deletePlan,
  duplicatePlan,
  fetchPlan,
  fetchPlans,
  savePlan,
  setActivePlan,
} from "./apiClient";
import { logout, subscribeToAuthChanges } from "./auth";
import { getEmptyPlan, semesterLabel } from "./data";
import { normalizePlan, toPlanCourse } from "./planStorage";
import AddToPlanModal from "./AddToPlanModal";
import ComparePlans from "./ComparePlans";
import Login from "./Login";
import Planner from "./Planner";
import { CompactPlanSelector } from "./PlanManager";
import "./App.css";

function AppHeader({
  currentPage,
  onNavigate,
  onLogout,
  userEmail,
  plans,
  activePlanId,
  planBusy,
  onSelectPlan,
}) {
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
              currentPage === "planner" || currentPage === "compare"
                ? "nav-link active"
                : "nav-link"
            }
            onClick={() => onNavigate("planner")}
          >
            My Planner
          </button>
        </nav>
      </div>

      <div className="topbar-actions">
        <CompactPlanSelector
          plans={plans}
          activePlanId={activePlanId}
          busy={planBusy}
          onSelectPlan={onSelectPlan}
        />
        {userEmail && <span className="user-email">{userEmail}</span>}
        <span className="term-label">UIUC · Fall 2026</span>
        <button type="button" className="logout-button" onClick={onLogout}>
          Logout
        </button>
      </div>
    </header>
  );
}

function CourseExplorer({
  onOpenAddToPlan,
  targetSemesterLabel,
  activePlanName,
}) {
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [failedSubjects, setFailedSubjects] = useState([]);
  const [staleCatalog, setStaleCatalog] = useState(false);
  const [visibleCount, setVisibleCount] = useState(60);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailCourse, setDetailCourse] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [addingCourseId, setAddingCourseId] = useState("");

  function cacheCourseDetails(details) {
    setCourses((current) =>
      current.map((item) => (item.id === details.id ? details : item))
    );
  }

  async function showDetails(course) {
    setDetailCourse(course);
    setDetailError("");
    setDetailLoading(true);
    try {
      const details = await getCourseDetails(course);
      setDetailCourse(details);
      cacheCourseDetails(details);
    } catch {
      setDetailError("Course details could not be loaded. Please try again.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleAddToPlan(course) {
    setAddingCourseId(course.id);
    setDetailError("");
    try {
      const details = await getCourseDetails(course);
      cacheCourseDetails(details);
      onOpenAddToPlan(details);
    } catch {
      setDetailCourse(course);
      setDetailLoading(false);
      setDetailError("Course details could not be loaded. Please try again.");
    } finally {
      setAddingCourseId("");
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
          onStale: () => { if (active) setStaleCatalog(true); },
          onSubjects: (items) => {
            if (active) setSubjects(items);
          },
          onBatch: (items) => {
            if (active) setCourses((current) => [...current, ...items]);
          },
        });

        if (active) {
          setCourses((current) => {
            const details = new Map(
              current
                .filter((course) => course.detailsLoaded)
                .map((course) => [course.id, course])
            );
            return data.courses.map(
              (course) => details.get(course.id) || course
            );
          });
          setFailedSubjects(data.failedSubjects);
        }
      } catch (err) {
        if (!active || err.name === "AbortError") return;
        setError(err.message || "Something went wrong.");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadCourses();
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const filteredCourses = useMemo(() => {
    const query = search.toLowerCase().trim();

    return courses.filter((course) => {
      const matchesSubject = subject === "ALL" || course.subject === subject;
      const matchesSearch =
        !query ||
        course.code.toLowerCase().includes(query) ||
        course.title.toLowerCase().includes(query);

      return matchesSubject && matchesSearch;
    });
  }, [courses, search, subject]);

  const visibleCourses = filteredCourses.slice(0, visibleCount);

  return (
    <main className="coursecraft">
      <section className="page-heading">
        <p className="eyebrow">UNIVERSITY OF ILLINOIS</p>
        <h1>Course Explorer</h1>
        <p className="subtitle">
          Find courses and start building your academic plan.
        </p>
        {activePlanName && (
          <p className="active-plan-banner">
            Active plan: <strong>{activePlanName}</strong>
          </p>
        )}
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
          placeholder="Search by course code or title..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setVisibleCount(60);
          }}
        />

        <select
          value={subject}
          onChange={(event) => {
            setSubject(event.target.value);
            setVisibleCount(60);
          }}
        >
          <option value="ALL">All departments</option>
          {subjects.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id} — {item.name}
            </option>
          ))}
        </select>
      </section>

      {staleCatalog && <p className="status-message">Some course information is from a saved catalog and may not reflect recent updates.</p>}
      {failedSubjects.length > 0 && (
        <p className="error-message">
          Some departments could not be loaded: {failedSubjects.join(", ")}.
          Reload to try again.
        </p>
      )}

      <div className="results-heading">
        <h2>Available Courses</h2>
        {!error && <span>{filteredCourses.length} courses found</span>}
      </div>

      {loading && (
        <p className="status-message">Loading departments from UIUC...</p>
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
        {visibleCourses.map((course) => (
          <article className="course-card" key={course.id}>
            <div className="course-card-top">
              <span className="course-code">{course.code}</span>
              <span className="credit-hours">
                {course.detailsLoaded
                  ? course.creditHours || "Credits unavailable"
                  : "View course for credits"}
              </span>
            </div>

            <h3>{course.title}</h3>

            <p className="course-description">
              {course.detailsLoaded
                ? course.description || "No description available."
                : "View course for description."}
            </p>

            <div className="course-card-actions">
              <button
                type="button"
                className="details-button"
                onClick={() => showDetails(course)}
              >
                View course
              </button>
              <button
                type="button"
                className="add-to-plan-button"
                disabled={addingCourseId === course.id}
                onClick={() => handleAddToPlan(course)}
              >
                {addingCourseId === course.id ? "Loading..." : "Add to Plan"}
              </button>
            </div>
          </article>
        ))}
      </section>

      {visibleCount < filteredCourses.length && (
        <button
          type="button"
          className="show-more-button"
          onClick={() => setVisibleCount((count) => count + 60)}
        >
          Show more courses
        </button>
      )}

      {detailCourse && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setDetailCourse(null)}
        >
          <div
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="course-detail-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="course-detail-title">
              {detailCourse.code}: {detailCourse.title}
            </h2>
            {detailLoading ? (
              <p>Loading course details...</p>
            ) : detailError ? (
              <p className="modal-error">{detailError}</p>
            ) : (
              <>
                <p>{detailCourse.creditHours || "Credit hours unavailable"}</p>
                <p>{detailCourse.description || "No description available."}</p>
              </>
            )}
            <div className="modal-actions">
              <button
                type="button"
                className="modal-cancel"
                onClick={() => setDetailCourse(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function toPlanSummaries(plans) {
  return plans.map((plan) => ({
    id: plan.id,
    name: plan.name,
  }));
}

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState("explorer");
  const [planSummaries, setPlanSummaries] = useState([]);
  const [activePlanId, setActivePlanIdState] = useState("");
  const [plan, setPlan] = useState(() => getEmptyPlan());
  const [planLoading, setPlanLoading] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [planError, setPlanError] = useState("");
  const [planReady, setPlanReady] = useState(false);
  const [courseToAdd, setCourseToAdd] = useState(null);
  const [preselectedSemesterId, setPreselectedSemesterId] = useState(null);
  const [toast, setToast] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveStatus, setSaveStatus] = useState("saved");
  const [saveRetry, setSaveRetry] = useState(0);
  const [comparePair, setComparePair] = useState(null);

  const activeUidRef = useRef(null);
  const activePlanIdRef = useRef("");
  const planRef = useRef(plan);
  const planReadyRef = useRef(false);
  const saveStatusRef = useRef("saved");
  const dirtyRef = useRef(false);
  const skipNextSaveRef = useRef(false);
  const saveSequenceRef = useRef(0);
  const saveTimerRef = useRef(null);
  const saveQueueRef = useRef(Promise.resolve());

  useEffect(() => {
    planRef.current = plan;
    activePlanIdRef.current = activePlanId;
    planReadyRef.current = planReady;
    saveStatusRef.current = saveStatus;
  }, [plan, activePlanId, planReady, saveStatus]);

  function clearAccountState() {
    setPlanSummaries([]);
    setActivePlanIdState("");
    setPlan(getEmptyPlan());
    setPlanReady(false);
    setPlanLoading(false);
    setPlanBusy(false);
    setPlanError("");
    setSaveError("");
    setSaveStatus("saved");
    setCurrentPage("explorer");
    setCourseToAdd(null);
    setPreselectedSemesterId(null);
    setComparePair(null);
    dirtyRef.current = false;
    skipNextSaveRef.current = true;
  }

  function markPlanDirty(updater) {
    dirtyRef.current = true;
    setPlan((current) => {
      const next = typeof updater === "function" ? updater(current) : updater;
      planRef.current = next;
      return next;
    });
  }

  async function flushPendingSave() {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    await saveQueueRef.current.catch(() => {});

    const uid = activeUidRef.current;
    const planId = activePlanIdRef.current;
    const snapshot = planRef.current;

    if (!uid || !planId || !planReadyRef.current) return;
    if (!dirtyRef.current && saveStatusRef.current === "saved") return;

    const sequence = ++saveSequenceRef.current;
    setSaveStatus("saving");
    setSaveError("");

    saveQueueRef.current = saveQueueRef.current.catch(() => {}).then(async () => {
      if (activeUidRef.current !== uid) return;
      await savePlan(planId, {
        name: snapshot.name,
        semesters: snapshot.semesters,
      });
      if (activeUidRef.current !== uid || sequence !== saveSequenceRef.current) {
        return;
      }
      dirtyRef.current = false;
      setSaveError("");
      setSaveStatus("saved");
      setPlanSummaries((current) =>
        current.map((item) =>
          item.id === planId ? { ...item, name: snapshot.name } : item
        )
      );
    });

    try {
      await saveQueueRef.current;
    } catch (err) {
      if (activeUidRef.current === uid) {
        setSaveError(err.message || "Could not save your academic plan.");
        setSaveStatus("error");
      }
      throw err;
    }
  }

  useEffect(() => {
    const unsubscribe = subscribeToAuthChanges((nextUser) => {
      activeUidRef.current = nextUser?.uid || null;
      setUser(nextUser);
      setAuthLoading(false);

      if (!nextUser) {
        clearAccountState();
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    const uid = user.uid;
    let cancelled = false;

    async function loadPlansForUser() {
      setPlanLoading(true);
      setPlanReady(false);
      setPlanError("");
      setSaveError("");
      skipNextSaveRef.current = true;
      dirtyRef.current = false;
      setPlan(getEmptyPlan());
      setActivePlanIdState("");
      setPlanSummaries([]);
      setComparePair(null);

      try {
        const data = await fetchPlans();
        if (cancelled || activeUidRef.current !== uid) return;

        const plans = (data.plans || []).map((item) => normalizePlan(item));
        const summaries = toPlanSummaries(plans);
        const selectedId =
          data.activePlanId && plans.some((item) => item.id === data.activePlanId)
            ? data.activePlanId
            : plans[0]?.id || "";

        const selected =
          plans.find((item) => item.id === selectedId) || getEmptyPlan();

        skipNextSaveRef.current = true;
        dirtyRef.current = false;
        setPlanSummaries(summaries);
        setActivePlanIdState(selectedId);
        setPlan(selected);
        setPlanReady(Boolean(selectedId));
      } catch (err) {
        if (cancelled || activeUidRef.current !== uid) return;
        setPlanError(err.message || "Could not load your academic plans.");
        skipNextSaveRef.current = true;
        dirtyRef.current = false;
        setPlan(getEmptyPlan());
        setPlanReady(false);
      } finally {
        if (!cancelled && activeUidRef.current === uid) {
          setPlanLoading(false);
        }
      }
    }

    loadPlansForUser();

    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user || !planReady || planLoading || !activePlanId) return undefined;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return undefined;
    }

    const uid = user.uid;
    const planId = activePlanId;
    const snapshot = {
      name: plan.name,
      semesters: plan.semesters,
    };
    const sequence = ++saveSequenceRef.current;
    setSaveStatus("saving");
    setSaveError("");

    saveTimerRef.current = window.setTimeout(() => {
      saveQueueRef.current = saveQueueRef.current.catch(() => {}).then(async () => {
        if (activeUidRef.current !== uid) return;
        await savePlan(planId, snapshot);
        if (
          activeUidRef.current !== uid ||
          sequence !== saveSequenceRef.current
        ) {
          return;
        }
        dirtyRef.current = false;
        setSaveError("");
        setSaveStatus("saved");
        setPlanSummaries((current) =>
          current.map((item) =>
            item.id === planId ? { ...item, name: snapshot.name } : item
          )
        );
      }).catch((err) => {
        if (
          activeUidRef.current !== uid ||
          sequence !== saveSequenceRef.current
        ) {
          return;
        }
        setSaveError(err.message || "Could not save your academic plan.");
        setSaveStatus("error");
      });
    }, 150);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [plan, planReady, planLoading, user, activePlanId, saveRetry]);

  useEffect(() => {
    if (saveStatus === "saved") return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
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
      if (dirtyRef.current || saveStatusRef.current !== "saved") {
        await flushPendingSave();
      }
      await logout();
    } catch {
      setToast("Could not log out. Please try again.");
    }
  }

  function handleNavigate(page) {
    setCurrentPage(page);
    if (page === "planner") {
      setPreselectedSemesterId(null);
      setComparePair(null);
    }
  }

  async function switchToPlan(nextPlanId, { persistActive = true } = {}) {
    if (!nextPlanId || nextPlanId === activePlanIdRef.current) return;

    setPlanBusy(true);
    try {
      await flushPendingSave();

      const data = await fetchPlan(nextPlanId);
      if (activeUidRef.current !== user?.uid) return;

      const nextPlan = normalizePlan(data);
      skipNextSaveRef.current = true;
      dirtyRef.current = false;
      setActivePlanIdState(nextPlan.id);
      setPlan(nextPlan);
      setPlanReady(true);
      setCourseToAdd(null);
      setComparePair(null);

      if (persistActive) {
        await setActivePlan(nextPlan.id);
      }
    } catch (err) {
      setToast(err.message || "Could not switch academic plans.");
    } finally {
      setPlanBusy(false);
    }
  }

  async function handleCreatePlan(name) {
    setPlanBusy(true);
    try {
      await flushPendingSave();
      const created = await createPlan(name);
      const nextPlan = normalizePlan(created);
      skipNextSaveRef.current = true;
      dirtyRef.current = false;
      setPlanSummaries((current) => [...current, { id: nextPlan.id, name: nextPlan.name }]);
      setActivePlanIdState(nextPlan.id);
      setPlan(nextPlan);
      setPlanReady(true);
      setCurrentPage("planner");
      setToast(`Created ${nextPlan.name}.`);
    } catch (err) {
      setToast(err.message || "Could not create plan.");
    } finally {
      setPlanBusy(false);
    }
  }

  async function handleDuplicatePlan(name) {
    if (!activePlanId) return;
    setPlanBusy(true);
    try {
      await flushPendingSave();
      const created = await duplicatePlan(activePlanId, name);
      const nextPlan = normalizePlan(created);
      skipNextSaveRef.current = true;
      dirtyRef.current = false;
      setPlanSummaries((current) => [...current, { id: nextPlan.id, name: nextPlan.name }]);
      setActivePlanIdState(nextPlan.id);
      setPlan(nextPlan);
      setPlanReady(true);
      setToast(`Duplicated as ${nextPlan.name}.`);
    } catch (err) {
      setToast(err.message || "Could not duplicate plan.");
    } finally {
      setPlanBusy(false);
    }
  }

  async function handleRenamePlan(name) {
    if (!activePlanId) return;
    markPlanDirty((current) => ({ ...current, name }));
    setPlanSummaries((current) =>
      current.map((item) =>
        item.id === activePlanId ? { ...item, name } : item
      )
    );
    setToast(`Renamed to ${name}.`);
  }

  async function handleDeletePlan() {
    if (!activePlanId) return;
    if (planSummaries.length <= 1) {
      setToast("You cannot delete your only academic plan.");
      return;
    }

    setPlanBusy(true);
    try {
      await flushPendingSave();
      const result = await deletePlan(activePlanId);
      const nextActiveId = result.activePlanId;
      const remaining = planSummaries.filter((item) => item.id !== activePlanId);
      setPlanSummaries(remaining);

      const data = await fetchPlan(nextActiveId);
      const nextPlan = normalizePlan(data);
      skipNextSaveRef.current = true;
      dirtyRef.current = false;
      setActivePlanIdState(nextPlan.id);
      setPlan(nextPlan);
      setPlanReady(true);
      setToast("Plan deleted.");
    } catch (err) {
      setToast(err.message || "Could not delete plan.");
    } finally {
      setPlanBusy(false);
    }
  }

  async function handleComparePlans(leftId, rightId) {
    setPlanBusy(true);
    try {
      await flushPendingSave();
      const [left, right] = await Promise.all([
        fetchPlan(leftId),
        fetchPlan(rightId),
      ]);
      setComparePair({
        left: normalizePlan(left),
        right: normalizePlan(right),
      });
      setCurrentPage("compare");
    } catch (err) {
      setToast(err.message || "Could not load plans for comparison.");
    } finally {
      setPlanBusy(false);
    }
  }

  function handleOpenAddToPlan(course) {
    setCourseToAdd(course);
  }

  function handleConfirmAdd(semesterId) {
    if (!courseToAdd) return;

    const planCourse = toPlanCourse(courseToAdd);
    const semester = plan.semesters.find((item) => item.id === semesterId);

    markPlanDirty((current) => ({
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
        semester ? semesterLabel(semester) : plan.name
      }.`
    );
    setCourseToAdd(null);
  }

  function handleRemoveCourse(courseId, semesterId) {
    markPlanDirty((current) => ({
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

    markPlanDirty((current) => ({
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
          <p className="status-message">Loading your academic plans...</p>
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
            plans={planSummaries}
            activePlanId={activePlanId}
            planBusy={planBusy}
            onSelectPlan={switchToPlan}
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
          Could not save plan: {saveError}{" "}
          <button
            type="button"
            onClick={() => setSaveRetry((count) => count + 1)}
          >
            Retry save
          </button>
        </div>
      )}

      {!saveError && (
        <p className="status-message save-status" role="status">
          {saveStatus === "saving" ? "Saving plan…" : `Saved · ${plan.name}`}
        </p>
      )}

      {currentPage === "explorer" ? (
        <CourseExplorer
          onOpenAddToPlan={handleOpenAddToPlan}
          activePlanName={plan.name}
          targetSemesterLabel={
            targetSemester ? semesterLabel(targetSemester) : null
          }
        />
      ) : currentPage === "compare" && comparePair ? (
        <ComparePlans
          planA={comparePair.left}
          planB={comparePair.right}
          onBack={() => {
            setComparePair(null);
            setCurrentPage("planner");
          }}
        />
      ) : (
        <Planner
          plan={plan}
          plans={planSummaries}
          activePlanId={activePlanId}
          planBusy={planBusy}
          onSelectPlan={switchToPlan}
          onCreatePlan={handleCreatePlan}
          onDuplicatePlan={handleDuplicatePlan}
          onRenamePlan={handleRenamePlan}
          onDeletePlan={handleDeletePlan}
          onComparePlans={handleComparePlans}
          onRemoveCourse={handleRemoveCourse}
          onMoveCourse={handleMoveCourse}
          onAddCourseForSemester={handleAddCourseForSemester}
        />
      )}

      {courseToAdd && (
        <AddToPlanModal
          course={courseToAdd}
          planName={plan.name}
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
