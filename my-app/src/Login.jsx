import { useState } from "react";
import {
  getAuthErrorMessage,
  loginWithEmail,
  registerWithEmail,
  resetPassword,
} from "./auth";

const MODES = {
  login: "login",
  register: "register",
  reset: "reset",
};

function Login() {
  const [mode, setMode] = useState(MODES.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setInfo("");
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setInfo("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter an email address.");
      return;
    }

    if (mode === MODES.reset) {
      setSubmitting(true);
      try {
        await resetPassword(trimmedEmail);
        setInfo("Password reset email sent. Check your inbox.");
      } catch (err) {
        setError(getAuthErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!password) {
      setError("Please enter a password.");
      return;
    }

    if (mode === MODES.register) {
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === MODES.register) {
        await registerWithEmail(trimmedEmail, password);
      } else {
        await loginWithEmail(trimmedEmail, password);
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const title =
    mode === MODES.register
      ? "Create account"
      : mode === MODES.reset
        ? "Reset password"
        : "Sign in";

  const subtitle =
    mode === MODES.register
      ? "Create a CourseCraft account to save your academic plan."
      : mode === MODES.reset
        ? "Enter your email and we will send a password reset link."
        : "Access the Course Explorer and your academic plan.";

  return (
    <main className="login-page">
      <div className="login-panel">
        <div className="login-brand">
          <span className="brand-icon">C</span>
          <span>
            Course<span className="brand-accent">Craft</span>
          </span>
        </div>

        <p className="login-eyebrow">UNIVERSITY OF ILLINOIS</p>
        <h1>{title}</h1>
        <p className="login-subtitle">{subtitle}</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />

          {mode !== MODES.reset && (
            <>
              <label htmlFor="password">Password</label>
              <div className="password-field">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={
                    mode === MODES.register
                      ? "new-password"
                      : "current-password"
                  }
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((current) => !current)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </>
          )}

          {mode === MODES.register && (
            <>
              <label htmlFor="confirm-password">Confirm password</label>
              <input
                id="confirm-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </>
          )}

          {error && <p className="login-error">{error}</p>}
          {info && <p className="login-info">{info}</p>}

          <button
            type="submit"
            className="login-button"
            disabled={submitting}
          >
            {submitting
              ? "Please wait..."
              : mode === MODES.register
                ? "Create account"
                : mode === MODES.reset
                  ? "Send reset email"
                  : "Sign in"}
          </button>
        </form>

        <div className="login-links">
          {mode === MODES.login && (
            <>
              <button
                type="button"
                className="login-link-button"
                onClick={() => switchMode(MODES.reset)}
              >
                Forgot password?
              </button>
              <p>
                Need an account?{" "}
                <button
                  type="button"
                  className="login-link-button"
                  onClick={() => switchMode(MODES.register)}
                >
                  Create one
                </button>
              </p>
            </>
          )}

          {mode === MODES.register && (
            <p>
              Already have an account?{" "}
              <button
                type="button"
                className="login-link-button"
                onClick={() => switchMode(MODES.login)}
              >
                Sign in
              </button>
            </p>
          )}

          {mode === MODES.reset && (
            <p>
              Remember your password?{" "}
              <button
                type="button"
                className="login-link-button"
                onClick={() => switchMode(MODES.login)}
              >
                Back to sign in
              </button>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

export default Login;
