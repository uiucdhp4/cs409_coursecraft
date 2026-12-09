import { getIdToken } from "./auth";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

async function parseResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }
  return null;
}

export async function apiRequest(path, options = {}) {
  const token = await getIdToken();
  if (!token) {
    throw new ApiError("You must be signed in to continue.", 401);
  }

  const headers = {
    Accept: "application/json",
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...options.headers,
    Authorization: `Bearer ${token}`,
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await parseResponse(response);

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed (${response.status})`,
      response.status,
      data
    );
  }

  return data;
}

export async function fetchPlans() {
  return apiRequest("/api/plans");
}

export async function fetchPlan(planId) {
  return apiRequest(`/api/plans/${planId}`);
}

export async function createPlan(name) {
  return apiRequest("/api/plans", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function savePlan(planId, plan) {
  return apiRequest(`/api/plans/${planId}`, {
    method: "PUT",
    body: JSON.stringify({
      name: plan.name,
      semesters: plan.semesters,
    }),
  });
}

export async function deletePlan(planId) {
  return apiRequest(`/api/plans/${planId}`, {
    method: "DELETE",
  });
}

export async function duplicatePlan(planId, name) {
  return apiRequest(`/api/plans/${planId}/duplicate`, {
    method: "POST",
    body: JSON.stringify(name ? { name } : {}),
  });
}

export async function setActivePlan(planId) {
  return apiRequest("/api/plans/active", {
    method: "PUT",
    body: JSON.stringify({ planId }),
  });
}

/** @deprecated Prefer fetchPlans + fetchPlan / savePlan with an explicit plan id. */
export async function fetchCurrentPlan() {
  return apiRequest("/api/plans/current");
}

/** @deprecated Prefer savePlan(planId, plan). */
export async function saveCurrentPlan(plan) {
  return apiRequest("/api/plans/current", {
    method: "PUT",
    body: JSON.stringify({
      name: plan.name,
      semesters: plan.semesters,
    }),
  });
}

export async function getPlanFeedback(plan) {
  return apiRequest("/api/plan-feedback", {
    method: "POST",
    body: JSON.stringify({ plan: { semesters: plan.semesters } }),
  });
}
