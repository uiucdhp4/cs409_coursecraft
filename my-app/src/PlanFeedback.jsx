import { useState } from "react";
import { getPlanFeedback } from "./apiClient";

export default function PlanFeedback({ plan, planBusy }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const planKey = JSON.stringify(plan.semesters);
  const hasCourses = plan.semesters.some((semester) => semester.courses.length > 0);

  async function handleReview() {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const data = await getPlanFeedback(plan);
      setResult({ planKey, text: data.feedback });
    } catch (err) {
      setError(err.message || "Could not get plan feedback. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="plan-feedback" aria-labelledby="plan-feedback-heading">
      <div>
        <h2 id="plan-feedback-heading">Get feedback on {plan.name}</h2>
        <p>Send your course and semester choices to Google Gemini for a short, AI-generated review. It cannot verify degree requirements or prerequisites; check those with your advisor.</p>
        {!hasCourses && <p>Add a course to request feedback.</p>}
      </div>
      <button type="button" onClick={handleReview} disabled={!hasCourses || loading || planBusy}>
        {loading ? "Reviewing plan…" : "Review with Gemini"}
      </button>
      {error && <p className="plan-feedback-error" role="alert">{error}</p>}
      {result && (result.planKey === planKey ? (
        <div className="plan-feedback-result" role="status">
          <h3>Gemini's feedback</h3>
          <p>{result.text}</p>
        </div>
      ) : <p role="status">Your plan has changed. Request a new review for updated feedback.</p>)}
    </section>
  );
}
