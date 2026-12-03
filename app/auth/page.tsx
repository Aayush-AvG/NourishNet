"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useSignIn, useSignUp } from "@clerk/nextjs";
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  Check,
  HandHeart,
  Leaf,
  LoaderCircle,
  Mail,
  PackageCheck,
  Utensils,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";

import "./auth-page.css";

type AuthMode = "login" | "register";
type AuthStep = "details" | "verify";
type AccountRole = "food_donor" | "food_recipient" | "volunteer";

const AFTER_AUTH = "/dashboard";
const PENDING_ROLE_KEY = "NourishNet-pending-account-role";

const roleOptions: {
  id: AccountRole;
  number: string;
  title: string;
  description: string;
  detail: string;
  icon: typeof HandHeart;
}[] = [
  {
    id: "food_donor",
    number: "01",
    title: "Share food",
    description: "I have good food to give.",
    detail: "DONOR",
    icon: HandHeart,
  },
  {
    id: "food_recipient",
    number: "02",
    title: "Find food",
    description: "I need food support.",
    detail: "RECIPIENT",
    icon: Utensils,
  },
  {
    id: "volunteer",
    number: "03",
    title: "Lend a hand",
    description: "I can help collect or deliver.",
    detail: "VOLUNTEER",
    icon: Bike,
  },
];

function isAccountRole(value: string | null): value is AccountRole {
  return (
    value === "food_donor" ||
    value === "food_recipient" ||
    value === "volunteer"
  );
}

function getErrorMessage(error: unknown): string {
  if (!error) return "Something went wrong. Please try again.";

  const value = error as {
    message?: string;
    longMessage?: string;
    errors?: Array<{ longMessage?: string; message?: string }>;
  };

  return (
    value.errors?.[0]?.longMessage ??
    value.errors?.[0]?.message ??
    value.longMessage ??
    value.message ??
    "Something went wrong. Please try again."
  );
}

async function saveAccountRole(role: AccountRole): Promise<void> {
  const response = await fetch("/api/onboarding/role", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;

    throw new Error(
      payload?.error ?? "Your account was created, but we couldn't save your account type.",
    );
  }
}

function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.89c-.58 2.96-2.27 5.48-4.78 7.18l7.73 6C44.35 37.97 46.98 31.89 46.98 24.55Z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19Z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.14 1.44-4.88 2.3-8.17 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"
      />
    </svg>
  );
}

export default function AuthPage() {
  const router = useRouter();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();

  const [mode, setMode] = useState<AuthMode>("login");
  const [step, setStep] = useState<AuthStep>("details");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [role, setRole] = useState<AccountRole | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "register") setMode("register");

    const pendingRole = window.sessionStorage.getItem(PENDING_ROLE_KEY);
    if (isAccountRole(pendingRole)) {
      setRole(pendingRole);
      setMode("register");
    }

    if (params.get("roleError") === "1") {
      setErrorMessage(
        "Your Google account is connected, but we couldn't save your account type. Select it again to finish setup.",
      );
      setMode("register");
    }
  }, []);

  function changeMode(nextMode: string) {
    const next = nextMode as AuthMode;
    setMode(next);
    setStep("details");
    setCode("");
    setErrorMessage("");
    setInfoMessage("");

    if (next === "login") {
      window.sessionStorage.removeItem(PENDING_ROLE_KEY);
    }
  }

  async function handleSendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setErrorMessage("Enter your email address to continue.");
      return;
    }

    if (mode === "register" && !role) {
      setErrorMessage("Choose how you'd like to take part before continuing.");
      return;
    }

    if (!signIn || !signUp) {
      setErrorMessage("Authentication is still loading. Please try again in a moment.");
      return;
    }

    setBusy(true);

    try {
      if (mode === "register") {
        const createResult = await signUp.create({
          emailAddress: normalizedEmail,
        });
        if (createResult.error) throw createResult.error;

        const sendResult = await signUp.verifications.sendEmailCode();
        if (sendResult.error) throw sendResult.error;

        if (role) window.sessionStorage.setItem(PENDING_ROLE_KEY, role);
      } else {
        // Clerk's email-code sign-in flow first creates a sign-in attempt.
        const createResult = await signIn.create({
          identifier: normalizedEmail,
        });
        if (createResult.error) throw createResult.error;

        const sendResult = await signIn.emailCode.sendCode();
        if (sendResult.error) throw sendResult.error;
      }

      setEmail(normalizedEmail);
      setStep("verify");
      setInfoMessage(`A one-time code is on its way to ${normalizedEmail}.`);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setInfoMessage("");

    if (!signIn || !signUp) {
      setErrorMessage("Authentication is still loading. Please try again.");
      return;
    }

    const submittedCode = code.trim();
    if (!submittedCode) {
      setErrorMessage("Enter the verification code from your email.");
      return;
    }

    setBusy(true);

    try {
      if (mode === "register") {
        const verifyResult = await signUp.verifications.verifyEmailCode({
          code: submittedCode,
        });
        if (verifyResult.error) throw verifyResult.error;

        if (signUp.status !== "complete") {
          throw new Error(
            "Your email is verified, but Clerk is waiting for another required account detail. Check your Clerk sign-up settings.",
          );
        }

        await signUp.finalize();

        if (!role) {
          throw new Error("Your account type is missing. Please select it and try again.");
        }

        await saveAccountRole(role);
        window.sessionStorage.removeItem(PENDING_ROLE_KEY);
      } else {
        const verifyResult = await signIn.emailCode.verifyCode({
          code: submittedCode,
        });
        if (verifyResult.error) throw verifyResult.error;

        if (signIn.status !== "complete") {
          throw new Error(
            "Your sign-in needs another verification step. Check your Clerk security settings.",
          );
        }

        await signIn.finalize();
      }

      router.replace(AFTER_AUTH);
      router.refresh();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setErrorMessage("");
    setInfoMessage("");

    if (!signIn) {
      setErrorMessage("Authentication is still loading. Please try again in a moment.");
      return;
    }

    if (mode === "register" && !role) {
      setErrorMessage("Choose how you'd like to take part before continuing with Google.");
      return;
    }

    setBusy(true);

    try {
      if (mode === "register" && role) {
        window.sessionStorage.setItem(PENDING_ROLE_KEY, role);
      } else {
        window.sessionStorage.removeItem(PENDING_ROLE_KEY);
      }

      const result = await signIn.sso({
        strategy: "oauth_google",
        // Both paths return through HandleSSOCallback so the selected role can
        // be saved after Clerk has established the session.
        redirectUrl: "/sso-callback",
        redirectCallbackUrl: "/sso-callback",
      });

      if (result.error) throw result.error;
    } catch (error) {
      setBusy(false);
      setErrorMessage(getErrorMessage(error));
    }
  }

  async function handleResendCode() {
    setErrorMessage("");
    setInfoMessage("");

    if (!signIn || !signUp) return;
    setBusy(true);

    try {
      const result =
        mode === "register"
          ? await signUp.verifications.sendEmailCode()
          : await signIn.emailCode.sendCode();

      if (result.error) throw result.error;
      setInfoMessage("A fresh code has been sent. Check your inbox.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function goBackToDetails() {
    setStep("details");
    setCode("");
    setErrorMessage("");
    setInfoMessage("");
  }

  return (
    <main className="share-auth">
      <div className="share-auth__backdrop" aria-hidden="true" />
      <div className="share-auth__grain" aria-hidden="true" />

      <div className="share-frame">
        <aside className="share-story" aria-label="About NourishNet">
          <div className="share-story__image" aria-hidden="true" />
          <div className="share-story__shade" aria-hidden="true" />

          <a className="share-brand" href="/" aria-label="NourishNet home">
            <span className="share-brand__mark">
              <Leaf size={17} strokeWidth={1.7} />
            </span>
            <span>Nourish<span className="share-brand__dot">Net.</span></span>
          </a>

          <div className="share-story__copy">
            <p className="share-eyebrow"><span /> FOOD IS BETTER SHARED</p>
            <h1>
              Good food.
              <br />
              Better
              <br />
              <em>tomorrow.</em>
            </h1>
            <p className="share-story__description">
              Every day, good food goes to waste while people nearby need a meal.
              NourishNet brings them together, one thoughtful hand-off at a time.
            </p>
          </div>

          <div className="share-story__bottom">
            <div className="share-note">
              <div className="share-note__icon">
                <PackageCheck size={18} strokeWidth={1.6} />
              </div>
              <div>
                <p className="share-note__label">A SMALL ACT, A REAL DIFFERENCE</p>
                <p className="share-note__text">Save good food. Share a better day.</p>
              </div>
            </div>
            <p className="share-story__credit">A COMMUNITY BUILT AROUND THE TABLE</p>
          </div>
        </aside>

        <section className="share-panel" aria-label="Sign in or create an account">
          <div className="share-panel__topline">
            <span>THE TABLE IS OPEN</span>
            <span className="share-panel__edition">COMMUNITY ACCESS <b>·</b> 01</span>
          </div>

          <div className="share-heading">
            <p className="share-heading__eyebrow">
              {step === "verify"
                ? "ONE LAST LITTLE STEP"
                : mode === "login"
                  ? "WELCOME BACK"
                  : "PULL UP A CHAIR"}
            </p>
            <h2>
              {step === "verify"
                ? "Check your inbox."
                : mode === "login"
                  ? "Good to see you."
                  : "Join the table."}
            </h2>
            <p>
              {step === "verify"
                ? "Enter the one-time code we sent. No password to remember."
                : mode === "login"
                  ? "Sign in and pick up where your community left off."
                  : "First, tell us how you'd like to make a difference."}
            </p>
          </div>

          {step === "details" ? (
            <Tabs value={mode} onValueChange={changeMode} className="share-tabs">
              <TabsList className="share-tabs__list" aria-label="Account access options">
                <TabsTrigger value="login" className="share-tabs__trigger">
                  Sign in
                </TabsTrigger>
                <TabsTrigger value="register" className="share-tabs__trigger">
                  Create account
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="share-tabs__content">
                <div className="share-methods">
                  <Button
                    type="button"
                    variant="outline"
                    className="share-google"
                    onClick={handleGoogle}
                    disabled={busy}
                  >
                    <GoogleMark />
                    <span>Continue with Google</span>
                    <ArrowRight size={16} />
                  </Button>
                  <div className="share-divider">
                    <span /> <i>OR USE YOUR EMAIL</i> <span />
                  </div>
                </div>

                <form onSubmit={handleSendCode} className="share-form">
                  <div className="share-field">
                    <Label htmlFor="login-email" className="share-label">
                      EMAIL ADDRESS
                    </Label>
                    <div className="share-input-wrap">
                      <Mail size={17} strokeWidth={1.65} aria-hidden="true" />
                      <Input
                        id="login-email"
                        type="email"
                        name="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        className="share-input"
                        required
                      />
                    </div>
                  </div>

                  <div className="share-hint-row">
                    <span><span className="share-status-dot" /> Passwordless and private</span>
                    <span>We'll email you a code</span>
                  </div>

                  <Button type="submit" className="share-submit" disabled={busy}>
                    {busy ? (
                      <LoaderCircle className="share-spinner" size={17} />
                    ) : (
                      <span>Send me a sign-in code</span>
                    )}
                    {!busy && <ArrowRight size={17} />}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="register" className="share-tabs__content">
                <div className="share-role-block">
                  <div className="share-role-heading">
                    <Label className="share-label">HOW WOULD YOU LIKE TO TAKE PART?</Label>
                    <span>CHOOSE ONE</span>
                  </div>

                  <div className="share-role-grid" role="group" aria-label="Choose your account type">
                    {roleOptions.map((option) => {
                      const Icon = option.icon;
                      const selected = role === option.id;

                      return (
                        <button
                          key={option.id}
                          type="button"
                          className={`share-role-card${selected ? " is-selected" : ""}`}
                          aria-pressed={selected}
                          onClick={() => {
                            setRole(option.id);
                            window.sessionStorage.setItem(PENDING_ROLE_KEY, option.id);
                            setErrorMessage("");
                          }}
                        >
                          <span className="share-role-card__number">{option.number}</span>
                          <span className="share-role-card__icon">
                            <Icon size={19} strokeWidth={1.7} />
                          </span>
                          <span className="share-role-card__copy">
                            <strong>{option.title}</strong>
                            <small>{option.description}</small>
                          </span>
                          <span className="share-role-card__detail">{option.detail}</span>
                          <span className="share-role-card__check">
                            {selected ? <Check size={13} /> : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="share-role-footnote">
                    Your role helps us bring you to the right part of the community.
                    You can complete the rest of your profile after joining.
                  </p>
                </div>

                <div className="share-methods share-methods--register">
                  <Button
                    type="button"
                    variant="outline"
                    className="share-google"
                    onClick={handleGoogle}
                    disabled={busy}
                  >
                    <GoogleMark />
                    <span>Sign up with Google</span>
                    <ArrowRight size={16} />
                  </Button>
                  <div className="share-divider">
                    <span /> <i>OR CONTINUE WITH EMAIL</i> <span />
                  </div>
                </div>

                <form onSubmit={handleSendCode} className="share-form share-form--register">
                  <div className="share-field">
                    <Label htmlFor="register-email" className="share-label">
                      EMAIL ADDRESS
                    </Label>
                    <div className="share-input-wrap">
                      <Mail size={17} strokeWidth={1.65} aria-hidden="true" />
                      <Input
                        id="register-email"
                        type="email"
                        name="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="you@example.com"
                        autoComplete="email"
                        className="share-input"
                        required
                      />
                    </div>
                  </div>

                  <Button type="submit" className="share-submit" disabled={busy}>
                    {busy ? (
                      <LoaderCircle className="share-spinner" size={17} />
                    ) : (
                      <span>Create my account</span>
                    )}
                    {!busy && <ArrowRight size={17} />}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          ) : (
            <form onSubmit={handleVerifyCode} className="share-form share-verify-form">
              <div className="share-verify-address">
                <span className="share-verify-address__icon">
                  <Mail size={15} />
                </span>
                <span>{email}</span>
                <button type="button" onClick={goBackToDetails}>
                  Edit
                </button>
              </div>

              <div className="share-field">
                <Label htmlFor="verification-code" className="share-label">
                  SIX-DIGIT VERIFICATION CODE
                </Label>
                <Input
                  id="verification-code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="••••••"
                  className="share-code-input"
                  required
                />
              </div>

              <Button type="submit" className="share-submit" disabled={busy || code.length < 6}>
                {busy ? (
                  <LoaderCircle className="share-spinner" size={17} />
                ) : (
                  <span>Verify and continue</span>
                )}
                {!busy && <ArrowRight size={17} />}
              </Button>

              <div className="share-code-actions">
                <button type="button" onClick={goBackToDetails}>
                  <ArrowLeft size={13} /> Back
                </button>
                <button type="button" onClick={handleResendCode} disabled={busy}>
                  Send a new code
                </button>
              </div>
            </form>
          )}

          {errorMessage && (
            <p className="share-message share-message--error" role="alert">
              {errorMessage}
            </p>
          )}
          {infoMessage && (
            <p className="share-message share-message--info" role="status">
              {infoMessage}
            </p>
          )}

          <div className="share-panel__footer">
            <span className="share-footer-line" />
            <p>
              <HandHeart size={14} strokeWidth={1.7} />
              Good food. Good people. Better together.
            </p>
            <a href="/">BACK TO NourishNet</a>
          </div>
        </section>
      </div>

      <p className="share-page-foot">A LITTLE LESS WASTE. A LITTLE MORE CARE.</p>
    </main>
  );
}
