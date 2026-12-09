import { useState } from "react";

function PromptDialog({
  title,
  label,
  initialValue = "",
  confirmLabel,
  onConfirm,
  onCancel,
}) {
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Please enter a plan name.");
      return;
    }
    onConfirm(trimmed);
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>{title}</h2>
        <form onSubmit={handleSubmit}>
          <label htmlFor="plan-name-input">{label}</label>
          <input
            id="plan-name-input"
            type="text"
            value={value}
            maxLength={120}
            autoFocus
            onChange={(event) => {
              setValue(event.target.value);
              setError("");
            }}
          />
          {error && <p className="modal-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="modal-cancel" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="modal-confirm">
              {confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>{title}</h2>
        <p className="modal-course">{message}</p>
        <div className="modal-actions">
          <button type="button" className="modal-cancel" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="modal-confirm" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function CompareDialog({ plans, activePlanId, onConfirm, onCancel }) {
  const others = plans.filter((plan) => plan.id !== activePlanId);
  const [leftId, setLeftId] = useState(activePlanId);
  const [rightId, setRightId] = useState(others[0]?.id || "");
  const [error, setError] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    if (!leftId || !rightId) {
      setError("Select two plans to compare.");
      return;
    }
    if (leftId === rightId) {
      setError("Choose two different plans.");
      return;
    }
    onConfirm(leftId, rightId);
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <h2>Compare Plans</h2>
        <form onSubmit={handleSubmit}>
          <label htmlFor="compare-left">First plan</label>
          <select
            id="compare-left"
            value={leftId}
            onChange={(event) => {
              setLeftId(event.target.value);
              setError("");
            }}
          >
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>

          <label htmlFor="compare-right">Second plan</label>
          <select
            id="compare-right"
            value={rightId}
            onChange={(event) => {
              setRightId(event.target.value);
              setError("");
            }}
          >
            {plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>

          {error && <p className="modal-error">{error}</p>}

          <div className="modal-actions">
            <button type="button" className="modal-cancel" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="modal-confirm">
              Compare
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PlanManager({
  plans,
  activePlanId,
  activePlanName,
  busy,
  onSelectPlan,
  onCreatePlan,
  onDuplicatePlan,
  onRenamePlan,
  onDeletePlan,
  onComparePlans,
}) {
  const [dialog, setDialog] = useState(null);
  const canDelete = plans.length > 1;
  const canCompare = plans.length > 1;

  return (
    <section className="plan-manager" aria-label="Plan management">
      <div className="plan-manager-row">
        <label className="plan-manager-label" htmlFor="active-plan-select">
          Active plan
        </label>
        <select
          id="active-plan-select"
          className="plan-select"
          value={activePlanId}
          disabled={busy}
          onChange={(event) => onSelectPlan(event.target.value)}
        >
          {plans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.name}
              {plan.id === activePlanId ? " (active)" : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="plan-manager-actions">
        <button
          type="button"
          className="details-button"
          disabled={busy}
          onClick={() => setDialog({ type: "create" })}
        >
          New Plan
        </button>
        <button
          type="button"
          className="details-button"
          disabled={busy}
          onClick={() =>
            setDialog({
              type: "duplicate",
              initialValue: `${activePlanName} (Copy)`,
            })
          }
        >
          Duplicate
        </button>
        <button
          type="button"
          className="details-button"
          disabled={busy}
          onClick={() =>
            setDialog({ type: "rename", initialValue: activePlanName })
          }
        >
          Rename
        </button>
        <button
          type="button"
          className="remove-course-button"
          disabled={busy || !canDelete}
          title={
            canDelete
              ? "Delete the active plan"
              : "You cannot delete your only plan"
          }
          onClick={() => setDialog({ type: "delete" })}
        >
          Delete
        </button>
        <button
          type="button"
          className="add-to-plan-button"
          disabled={busy || !canCompare}
          onClick={() => setDialog({ type: "compare" })}
        >
          Compare Plans
        </button>
      </div>

      {dialog?.type === "create" && (
        <PromptDialog
          title="New Plan"
          label="Plan name"
          initialValue="Plan A"
          confirmLabel="Create"
          onCancel={() => setDialog(null)}
          onConfirm={async (name) => {
            setDialog(null);
            await onCreatePlan(name);
          }}
        />
      )}

      {dialog?.type === "duplicate" && (
        <PromptDialog
          title="Duplicate Plan"
          label="Name for the copy"
          initialValue={dialog.initialValue}
          confirmLabel="Duplicate"
          onCancel={() => setDialog(null)}
          onConfirm={async (name) => {
            setDialog(null);
            await onDuplicatePlan(name);
          }}
        />
      )}

      {dialog?.type === "rename" && (
        <PromptDialog
          title="Rename Plan"
          label="Plan name"
          initialValue={dialog.initialValue}
          confirmLabel="Save name"
          onCancel={() => setDialog(null)}
          onConfirm={async (name) => {
            setDialog(null);
            await onRenamePlan(name);
          }}
        />
      )}

      {dialog?.type === "delete" && (
        <ConfirmDialog
          title="Delete Plan"
          message={`Delete “${activePlanName}”? This cannot be undone.`}
          confirmLabel="Delete plan"
          onCancel={() => setDialog(null)}
          onConfirm={async () => {
            setDialog(null);
            await onDeletePlan();
          }}
        />
      )}

      {dialog?.type === "compare" && (
        <CompareDialog
          plans={plans}
          activePlanId={activePlanId}
          onCancel={() => setDialog(null)}
          onConfirm={(leftId, rightId) => {
            setDialog(null);
            onComparePlans(leftId, rightId);
          }}
        />
      )}
    </section>
  );
}

export function CompactPlanSelector({
  plans,
  activePlanId,
  busy,
  onSelectPlan,
}) {
  return (
    <label className="compact-plan-selector">
      <span className="sr-only">Active plan</span>
      <select
        className="plan-select compact"
        value={activePlanId}
        disabled={busy || plans.length === 0}
        onChange={(event) => onSelectPlan(event.target.value)}
        aria-label="Active academic plan"
      >
        {plans.map((plan) => (
          <option key={plan.id} value={plan.id}>
            {plan.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default PlanManager;
