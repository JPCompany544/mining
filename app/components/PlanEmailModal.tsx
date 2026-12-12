"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { MiningMode } from "../config/mining";
import { useMiningStore } from "../store/useMiningStore";
import { PAYMENT_OPTIONS, PaymentCoin, formatCryptoForOption } from "../config/paymentOptions";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/config";
import { ensureMinerProfile } from "@/lib/supabase/minerProfile";
import { trackActivity } from "@/lib/activity/trackClient";
import Portal from "./Portal";

interface PlanEmailModalProps {
  plan: MiningMode | null;
  isOpen: boolean;
  onClose: () => void;
}

function playSoundChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.12);
    osc.frequency.setValueAtTime(783.99, now + 0.24);
    osc.frequency.setValueAtTime(1046.5, now + 0.36);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.15);
  } catch {}
}

export default function PlanEmailModal({ plan, isOpen, onClose }: PlanEmailModalProps) {
  const router = useRouter();
  const cardRef = useRef<HTMLDivElement>(null);

  // Multi-step: 1 = Sign Up / Sign In, 2 = Deposit Payment, 3 = Confirmation
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Auth states
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [currentUser, setCurrentUser] = useState<{ id: string; email?: string } | null>(null);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState("");

  // Payment states
  const [selectedCoin, setSelectedCoin] = useState<PaymentCoin>("usdt");
  const [investmentAmount, setInvestmentAmount] = useState<number>(150);
  const [copiedType, setCopiedType] = useState<"address" | "amount" | null>(null);
  const [showQr, setShowQr] = useState(false);

  // Step 3 Confirmation state
  const [verificationStage, setVerificationStage] = useState(0);
  const [depositId, setDepositId] = useState<string | null>(null);
  const [depositStatus, setDepositStatus] = useState<"pending" | "confirmed" | "rejected" | null>(null);
  const [depositError, setDepositError] = useState("");

  const setUserEmail = useMiningStore((s) => s.setUserEmail);
  const setPlanPaid = useMiningStore((s) => s.setPlanPaid);
  const startFreeTrial = useMiningStore((s) => s.startFreeTrial);
  const existingEmail = useMiningStore((s) => s.userEmail);
  const { isConfigured, siteUrl } = getSupabaseEnv();

  // Reset scroll to top when step changes
  useEffect(() => {
    if (cardRef.current) {
      cardRef.current.scrollTop = 0;
    }
  }, [step]);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // Check auth and reset states when modal opens
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setError("");
      setCopiedType(null);
      setShowQr(false);
      if (plan) {
        setInvestmentAmount(plan.priceUsd);
      }
      setVerificationStage(0);
      setDepositId(null);
      setDepositStatus(null);
      setDepositError("");
      setPassword("");
      setConfirmPassword("");

      if (cardRef.current) {
        cardRef.current.scrollTop = 0;
      }

      if (isConfigured) {
        const supabase = createClient();
        supabase.auth.getUser().then(({ data }) => {
          if (data?.user) {
            setCurrentUser({ id: data.user.id, email: data.user.email });
            if (data.user.email) setEmail(data.user.email);
            if (plan) {
              supabase.auth
                .updateUser({
                  data: {
                    selected_plan: plan.name,
                    selected_plan_price: plan.priceUsd,
                    selected_plan_at: new Date().toISOString(),
                  },
                })
                .catch(() => {});
            }
          } else {
            setCurrentUser(null);
            setEmail(existingEmail || "");
          }
        });
      } else {
        setEmail(existingEmail || "");
      }
    }
  }, [isOpen, existingEmail, isConfigured, plan]);

  const activeOption = PAYMENT_OPTIONS[selectedCoin];

  const validInvestment = useMemo(() => {
    if (!plan) return 0;
    const num = Number(investmentAmount);
    if (!Number.isFinite(num) || num < plan.priceUsd) return plan.priceUsd;
    if (num > plan.maxPriceUsd) return plan.maxPriceUsd;
    return Math.round(num);
  }, [plan, investmentAmount]);

  const weeklyEstimatedUsd = useMemo(() => {
    if (!plan) return 0;
    return Math.round((validInvestment * plan.weeklyRatePct) / 100);
  }, [plan, validInvestment]);

  // Calculate exact crypto payment amount
  const cryptoAmount = useMemo(() => {
    if (!plan) return "0";
    return formatCryptoForOption(validInvestment, activeOption);
  }, [plan, validInvestment, activeOption]);

  const handleCopy = useCallback(
    (text: string, type: "address" | "amount") => {
      if (navigator?.clipboard) {
        navigator.clipboard.writeText(text);
        setCopiedType(type);
        setTimeout(() => setCopiedType(null), 2200);
        trackActivity(
          type === "address" ? "copy_address" : "copy_amount",
          `Copied deposit ${type} (${activeOption.symbol})`,
          { plan: plan?.name, coin: activeOption.symbol, type }
        );
      }
    },
    [activeOption.symbol, plan?.name]
  );

  // Handle Logged-In User Quick Proceed
  const handleProceedExisting = async () => {
    if (currentUser?.email) {
      setUserEmail(currentUser.email);
    }
    if (isConfigured && plan) {
      try {
        const supabase = createClient();
        await supabase.auth.updateUser({
          data: {
            selected_plan: plan.name,
            selected_plan_price: plan.priceUsd,
            selected_plan_at: new Date().toISOString(),
          },
        });
      } catch {}
    }
    setStep(2);
  };

  // Step 1: Submit Account -> Proceed to Payment
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    if (authMode === "register") {
      if (password.length < 6) {
        setError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match. Please check again.");
        return;
      }
    }

    // Fallback if Supabase credentials are not yet configured
    if (!isConfigured) {
      setUserEmail(cleanEmail);
      setStep(2);
      return;
    }

    setAuthLoading(true);

    try {
      const supabase = createClient();

      if (authMode === "register") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              username: username.trim() || cleanEmail.split("@")[0],
              ...(plan
                ? {
                    selected_plan: plan.name,
                    selected_plan_price: plan.priceUsd,
                    selected_plan_at: new Date().toISOString(),
                  }
                : {}),
            },
            emailRedirectTo: `${siteUrl}/auth/callback`,
          },
        });

        if (signUpError) {
          const lower = signUpError.message.toLowerCase();
          if (
            lower.includes("already registered") ||
            lower.includes("already exists") ||
            lower.includes("user already registered")
          ) {
            setError(
              "An account with this email already exists. Click 'Sign In' above to log in."
            );
          } else {
            setError(signUpError.message);
          }
          setAuthLoading(false);
          return;
        }

        // Check if email already existed (anti-enumeration)
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          setError(
            "An account with this email already exists. Click 'Sign In' above to log in."
          );
          setAuthLoading(false);
          return;
        }

        if (data.user) {
          await ensureMinerProfile(supabase, data.user, username.trim());
          setCurrentUser({ id: data.user.id, email: data.user.email });
        }
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (signInError) {
          setError("Incorrect email or password. Please try again.");
          setAuthLoading(false);
          return;
        }

        if (data.user) {
          setCurrentUser({ id: data.user.id, email: data.user.email });
          if (plan) {
            try {
              await supabase.auth.updateUser({
                data: {
                  selected_plan: plan.name,
                  selected_plan_price: plan.priceUsd,
                  selected_plan_at: new Date().toISOString(),
                },
              });
            } catch {}
          }
        }
      }

      // Success -> Advance to Step 2 Deposit Payment
      setUserEmail(cleanEmail);
      if (typeof window !== "undefined") {
        try {
          localStorage.setItem("chukohash_user_email", cleanEmail);
        } catch {}
      }
      trackActivity(
        authMode === "register" ? "auth_signup" : "auth_login",
        `${authMode === "register" ? "Registered" : "Signed in"} (${cleanEmail})`,
        { plan: plan?.name, email: cleanEmail }
      );
      setAuthLoading(false);
      setStep(2);
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.");
      setAuthLoading(false);
    }
  };

  // Step 2: Start 2 Days Free Trial -> Unlock Dashboard Directly (Node Starter only)
  const isStarterTrialEligible = Boolean(plan && (plan.id === "starter" || plan.tierIndex === 0));

  const handleStartFreeTrial = () => {
    if (!plan || !isStarterTrialEligible) return;
    startFreeTrial(0);
    trackActivity("trial_started", `Started 2-Day Free Trial (${plan.name})`, {
      plan: plan.name,
      tierIndex: 0,
    });
    if (isConfigured) {
      try {
        const supabase = createClient();
        const nowIso = new Date().toISOString();
        const endsIso = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
        supabase.auth
          .updateUser({
            data: {
              free_trial_started: true,
              free_trial_plan: plan.name,
              free_trial_started_at: nowIso,
              free_trial_ends_at: endsIso,
            },
          })
          .catch(() => {});
      } catch {}
    }
    onClose();
    router.push("/dashboard");
  };

  // Step 2: "I Have Paid" -> Step 3: Create deposit record & wait for admin confirmation
  const handleConfirmPayment = async () => {
    if (!plan) return;
    setStep(3);
    setVerificationStage(1);
    setDepositStatus("pending");
    setDepositError("");

    try {
      const res = await fetch("/api/deposits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_name: plan.name,
          plan_price_usd: validInvestment,
          tier_index: plan.tierIndex,
          coin_symbol: activeOption.symbol,
          coin_network: activeOption.network,
          crypto_amount: cryptoAmount,
          wallet_address: activeOption.address,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Failed to submit payment");
      }

      const data = await res.json();
      setDepositId(data.deposit.id);
      setVerificationStage(2);
      trackActivity(
        "deposit_submitted",
        `Submitted $${validInvestment} ${activeOption.symbol} payment (${plan.name})`,
        {
          plan: plan.name,
          amountUsd: validInvestment,
          coin: activeOption.symbol,
          depositId: data.deposit?.id,
        }
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setDepositError(msg);
      setVerificationStage(0);
    }
  };

  // Poll deposit status every 4 seconds once we have a depositId
  useEffect(() => {
    if (!depositId || depositStatus !== "pending") return;

    const poll = async () => {
      try {
        const res = await fetch(`/api/deposits/${depositId}/status`);
        if (!res.ok) return;
        const data = await res.json();

        if (data.status === "confirmed") {
          setDepositStatus("confirmed");
          setVerificationStage(3);
          playSoundChime();

          // Redirect to dashboard after a moment
          setTimeout(() => {
            if (plan) {
              setPlanPaid(true, plan.tierIndex);
            }
            onClose();
            router.push("/dashboard");
          }, 2200);
        } else if (data.status === "rejected") {
          setDepositStatus("rejected");
          setVerificationStage(4);
          if (data.admin_note) {
            setDepositError(data.admin_note);
          }
        }
      } catch {
        // Silently retry on network errors
      }
    };

    const interval = setInterval(poll, 4000);
    // Run immediately on mount too
    poll();

    return () => clearInterval(interval);
  }, [depositId, depositStatus, plan, setPlanPaid, onClose, router]);

  if (!isOpen || !plan) return null;

  return (
    <Portal>
      <div className="plan-modal-overlay" onClick={step === 3 ? undefined : onClose}>
        <div
          ref={cardRef}
          className="plan-modal-card checkout-card"
          onClick={(e) => e.stopPropagation()}
        >
          {step !== 3 && (
            <button className="plan-modal-close" onClick={onClose} aria-label="Close modal">
              ✕
            </button>
          )}

          {/* ─── STEP 1: CREATE ACCOUNT OR SIGN IN ─── */}
          {step === 1 && (
            <div className="checkout-step-container">
              <div className="plan-modal-header">
                <span className="plan-badge-inline">{plan.name}</span>
                <h3 className="plan-modal-title">
                  {currentUser ? "Confirm Your Plan" : "Create Your Account"}
                </h3>
                <p className="plan-modal-sub">
                  Deposit{" "}
                  <strong style={{ color: "#ffae19" }}>
                    {plan.priceUsd === plan.maxPriceUsd
                      ? `$${plan.priceUsd.toLocaleString()}`
                      : `$${plan.priceUsd.toLocaleString()} – $${plan.maxPriceUsd.toLocaleString()}`}
                  </strong>{" "}
                  for <strong style={{ color: "#22c55e" }}>{plan.returnLabel}</strong>.
                </p>
              </div>

              {/* If user is already logged in */}
              {currentUser ? (
                <div className="plan-modal-form">
                  <div className="modal-auth-logged-card">
                    <div className="malc-top">
                      <span className="malc-badge">
                        <span className="malc-dot" />
                        LOGGED IN ACCOUNT
                      </span>
                      <button
                        type="button"
                        className="malc-switch-btn"
                        onClick={() => {
                          setCurrentUser(null);
                          setPassword("");
                          setConfirmPassword("");
                        }}
                      >
                        Use Different Account
                      </button>
                    </div>
                    <div className="malc-email">{currentUser.email}</div>
                  </div>

                  <div className="plan-modal-specs">
                    <div className="pms-row">
                      <span>Selected Plan:</span>
                      <strong>{plan.name}</strong>
                    </div>
                    <div className="pms-row">
                      <span>{plan.priceUsd === plan.maxPriceUsd ? "Plan Deposit:" : "Deposit Range:"}</span>
                      <strong style={{ color: "#ffae19" }}>
                        {plan.priceUsd === plan.maxPriceUsd
                          ? `$${plan.priceUsd.toLocaleString()} USD`
                          : `$${plan.priceUsd.toLocaleString()} – $${plan.maxPriceUsd.toLocaleString()} USD`}
                      </strong>
                    </div>
                    <div className="pms-row">
                      <span>Expected Return:</span>
                      <strong style={{ color: "#22c55e" }}>{plan.returnLabel}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="plan-modal-submit"
                    onClick={handleProceedExisting}
                  >
                    CONTINUE TO PAYMENT →
                  </button>
                </div>
              ) : (
                /* If user needs to register or log in */
                <div>
                  <div className="modal-auth-tabs">
                    <button
                      type="button"
                      className={`modal-auth-tab ${authMode === "register" ? "active" : ""}`}
                      onClick={() => {
                        setAuthMode("register");
                        setError("");
                      }}
                    >
                      Create Account
                    </button>
                    <button
                      type="button"
                      className={`modal-auth-tab ${authMode === "login" ? "active" : ""}`}
                      onClick={() => {
                        setAuthMode("login");
                        setError("");
                      }}
                    >
                      Sign In
                    </button>
                  </div>

                  {error && <div className="plan-input-error" style={{ marginBottom: "0.9rem" }}>{error}</div>}

                  <form onSubmit={handleAuthSubmit} className="plan-modal-form">
                    <div className="plan-input-group">
                      <label htmlFor="planUserEmail">Your Email Address</label>
                      <div className="plan-email-input-wrap">
                        <input
                          id="planUserEmail"
                          type="email"
                          placeholder="you@example.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (error) setError("");
                          }}
                          autoFocus
                          required
                        />
                      </div>
                    </div>

                    {authMode === "register" && (
                      <div className="plan-input-group">
                        <label htmlFor="planUsername">Your Name or Username (Optional)</label>
                        <input
                          id="planUsername"
                          type="text"
                          placeholder="e.g. Alex"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="plan-input-group">
                      <label htmlFor="planPassword">Password</label>
                      <div className="auth-input-wrap" style={{ position: "relative" }}>
                        <input
                          id="planPassword"
                          type={showPassword ? "text" : "password"}
                          placeholder={authMode === "register" ? "At least 6 characters" : "Your password"}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError("");
                          }}
                          required
                          minLength={6}
                          style={{ width: "100%", paddingRight: "40px" }}
                        />
                        <button
                          type="button"
                          className="auth-toggle-pwd"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          style={{ position: "absolute", right: "12px", background: "none", border: "none", color: "#94a3b8", cursor: "pointer" }}
                        >
                          {showPassword ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24"></path>
                              <line x1="1" y1="1" x2="23" y2="23"></line>
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                              <circle cx="12" cy="12" r="3"></circle>
                            </svg>
                          )}
                        </button>
                      </div>
                    </div>

                    {authMode === "register" && (
                      <div className="plan-input-group">
                        <label htmlFor="planConfirmPassword">Confirm Password</label>
                        <input
                          id="planConfirmPassword"
                          type={showPassword ? "text" : "password"}
                          placeholder="Re-type password"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (error) setError("");
                          }}
                          required
                        />
                      </div>
                    )}

                    <div className="plan-modal-specs">
                      <div className="pms-row">
                        <span>Selected Plan:</span>
                        <strong>{plan.name}</strong>
                      </div>
                      <div className="pms-row">
                        <span>{plan.priceUsd === plan.maxPriceUsd ? "Plan Deposit:" : "Deposit Range:"}</span>
                        <strong style={{ color: "#ffae19" }}>
                          {plan.priceUsd === plan.maxPriceUsd
                            ? `$${plan.priceUsd.toLocaleString()} USD`
                            : `$${plan.priceUsd.toLocaleString()} – $${plan.maxPriceUsd.toLocaleString()} USD`}
                        </strong>
                      </div>
                      <div className="pms-row">
                        <span>Expected Return:</span>
                        <strong style={{ color: "#22c55e" }}>{plan.returnLabel}</strong>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="plan-modal-submit"
                      disabled={authLoading}
                    >
                      {authLoading ? "PROCESSING..." : "CONTINUE TO PAYMENT →"}
                    </button>
                  </form>

                  <p className="plan-modal-footer-note">
                    {authMode === "register"
                      ? "Your account gives you access to your personal mining dashboard and automatic payouts."
                      : "Sign in with your password to continue to payment."}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ─── STEP 2: PROFESSIONAL CLEAN DEPOSIT PAYMENT ─── */}
          {step === 2 && (
            <div className="checkout-step-container">
              {/* Header with simple navigation */}
              <div className="pro-checkout-header">
                <button
                  type="button"
                  className="pro-back-btn"
                  onClick={() => setStep(1)}
                >
                  ← Back
                </button>
                <div className="pro-badge">
                  <span className="dot" />
                  Payment Ready
                </div>
              </div>

              {/* Plan Summary Card */}
              <div className="pro-summary-card">
                <div className="pro-summary-left">
                  <span className="pro-plan-title">{plan.name}</span>
                  <span className="pro-user-email">{email}</span>
                </div>
                <div className="pro-summary-right">
                  <span className="pro-plan-price">${validInvestment.toLocaleString()} USD</span>
                  <span className="pro-plan-payout">
                    {plan.priceUsd === plan.maxPriceUsd
                      ? plan.returnLabel
                      : `+$${weeklyEstimatedUsd.toLocaleString()}/wk · ${plan.returnLabel}`}
                  </span>
                </div>
              </div>

              {/* Immediate 2-Day Free Trial CTA (Node Starter tier only) */}
              {isStarterTrialEligible && (
                <>
                  <div className="pro-trial-top-box">
                    <button
                      type="button"
                      className="pro-trial-btn"
                      onClick={handleStartFreeTrial}
                    >
                      Start 2 Days Free Trial →
                    </button>
                    <p className="pro-trial-note">
                      Start mining immediately with zero upfront deposit.
                    </p>
                  </div>

                  <div className="pro-or-divider">
                    <span>OR PAY NOW TO ACTIVATE</span>
                  </div>
                </>
              )}

              {/* Investment Amount Selector (Only for range-based plans) */}
              {plan.maxPriceUsd > plan.priceUsd && (
                <div className="pro-invest-box">
                  <div className="pro-invest-header">
                    <label htmlFor="investAmountInput" className="pro-section-title" style={{ marginBottom: 0 }}>
                      Investment Amount (USD)
                    </label>
                    <span className="pro-invest-range">
                      Range: ${plan.priceUsd.toLocaleString()} – ${plan.maxPriceUsd.toLocaleString()}
                    </span>
                  </div>

                  <div className="pro-invest-input-row">
                    <div className="pro-invest-input-wrap">
                      <span className="pro-invest-currency">$</span>
                      <input
                        id="investAmountInput"
                        type="number"
                        min={plan.priceUsd}
                        max={plan.maxPriceUsd}
                        step={50}
                        value={investmentAmount}
                        onChange={(e) => setInvestmentAmount(Number(e.target.value))}
                        onBlur={() => setInvestmentAmount(validInvestment)}
                        className="pro-invest-input"
                      />
                    </div>
                    <div className="pro-invest-presets">
                      {[
                        plan.priceUsd,
                        Math.round((plan.priceUsd + plan.maxPriceUsd) / 2 / 50) * 50,
                        plan.maxPriceUsd,
                      ].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={`pro-invest-preset ${validInvestment === preset ? "active" : ""}`}
                          onClick={() => setInvestmentAmount(preset)}
                        >
                          ${preset.toLocaleString()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="range"
                    min={plan.priceUsd}
                    max={plan.maxPriceUsd}
                    step={50}
                    value={validInvestment}
                    onChange={(e) => setInvestmentAmount(Number(e.target.value))}
                    className="pro-invest-slider"
                    aria-label="Adjust investment amount"
                  />
                </div>
              )}

              {/* Currency Selector (Horizontal scrollable on mobile) */}
              <div className="pro-coin-selector-wrap">
                <label className="pro-section-title">Select Payment Coin:</label>
                <div className="pro-coin-grid">
                  {(Object.keys(PAYMENT_OPTIONS) as PaymentCoin[]).map((coinKey) => {
                    const opt = PAYMENT_OPTIONS[coinKey];
                    const isSelected = selectedCoin === coinKey;
                    return (
                      <button
                        key={coinKey}
                        type="button"
                        className={`pro-coin-btn ${isSelected ? "selected" : ""}`}
                        onClick={() => {
                          setSelectedCoin(coinKey);
                          trackActivity("coin_selected", `Selected payment coin: ${opt.symbol}`, {
                            coin: opt.symbol,
                            network: opt.network,
                            plan: plan?.name,
                          });
                        }}
                      >
                        <img
                          src={opt.icon}
                          alt={opt.symbol}
                          className="pro-coin-icon"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                        <span className="pro-coin-name">{opt.symbol}</span>
                        <span className="pro-coin-network">{opt.network.split(" ")[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Payment Details Container */}
              <div className="pro-deposit-details">
                {/* Amount Row */}
                <div className="pro-detail-row">
                  <div className="pro-detail-header">
                    <span className="pro-detail-label">Amount to Send</span>
                    <span className="pro-network-pill">{activeOption.network}</span>
                  </div>
                  <div
                    className="pro-amount-box"
                    onClick={() => handleCopy(cryptoAmount, "amount")}
                    style={{ cursor: "pointer" }}
                    title="Tap to copy"
                  >
                    <div className="pro-amount-text">
                      {cryptoAmount} {activeOption.symbol}
                    </div>
                    <button
                      type="button"
                      className="pro-copy-sm-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopy(cryptoAmount, "amount");
                      }}
                    >
                      {copiedType === "amount" ? "Copied ✓" : "Copy"}
                    </button>
                  </div>
                </div>

                {/* Deposit Address Row */}
                <div className="pro-detail-row">
                  <div className="pro-detail-header">
                    <span className="pro-detail-label">Deposit Address</span>
                    <span style={{ fontSize: "0.75rem", color: "#22c55e", fontWeight: 700 }}>
                      {copiedType === "address" ? "Copied to clipboard ✓" : "Tap to copy"}
                    </span>
                  </div>
                  <div
                    className="pro-address-box"
                    onClick={() => handleCopy(activeOption.address, "address")}
                    style={{
                      cursor: "pointer",
                      borderColor: copiedType === "address" ? "#22c55e" : undefined,
                      background: copiedType === "address" ? "rgba(34, 197, 94, 0.1)" : undefined,
                    }}
                    title="Tap to copy"
                  >
                    {activeOption.address}
                  </div>
                  <button
                    type="button"
                    className="pro-copy-full-btn"
                    onClick={() => handleCopy(activeOption.address, "address")}
                    style={{
                      borderColor: copiedType === "address" ? "#22c55e" : undefined,
                      color: copiedType === "address" ? "#22c55e" : undefined,
                      background: copiedType === "address" ? "rgba(34, 197, 94, 0.15)" : undefined,
                    }}
                  >
                    {copiedType === "address" ? "Address Copied to Clipboard ✓" : "Copy Wallet Address"}
                  </button>
                </div>

                {/* Optional QR Code Button */}
                <div>
                  <button
                    type="button"
                    className="pro-qr-toggle-btn"
                    onClick={() => setShowQr(!showQr)}
                  >
                    {showQr ? "Hide QR Code ▲" : "Show QR Code ▼"}
                  </button>

                  {showQr && (
                    <div className="pro-qr-container" style={{ marginTop: "0.5rem" }}>
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                          activeOption.address
                        )}&color=ffae19&bgcolor=080d1a`}
                        alt="Payment QR"
                        className="pro-qr-image"
                      />
                      <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Scan with your crypto wallet</span>
                    </div>
                  )}
                </div>
              </div>

              {/* CTA: Confirm Payment */}
              <button
                type="button"
                className="pro-submit-payment-btn"
                onClick={handleConfirmPayment}
              >
                I Have Sent the Payment →
              </button>

              <p className="pro-payment-tip">
                Send only <strong>{activeOption.symbol}</strong> using the <strong>{activeOption.network}</strong>. Your plan activates automatically once received.
              </p>
            </div>
          )}

          {/* ─── STEP 3: PAYMENT CONFIRMATION (ADMIN-CONTROLLED) ─── */}
          {step === 3 && (
            <div className="pro-confirm-wrapper">
              {/* Error submitting deposit */}
              {verificationStage === 0 && depositError && (
                <>
                  <div className="pro-confirm-icon-wrap" style={{ background: "rgba(239, 68, 68, 0.12)", borderColor: "#ef4444" }}>
                    <span style={{ fontSize: "1.8rem", color: "#ef4444" }}>!</span>
                  </div>
                  <h3 className="pro-confirm-title">Could Not Submit</h3>
                  <p className="pro-confirm-sub">{depositError}</p>
                  <button
                    type="button"
                    className="pro-submit-payment-btn"
                    style={{ maxWidth: 280 }}
                    onClick={() => { setStep(2); setDepositError(""); }}
                  >
                    ← Go Back &amp; Try Again
                  </button>
                </>
              )}

              {/* Stage 1: Submitting to server */}
              {verificationStage === 1 && (
                <>
                  <div className="pro-confirm-icon-wrap">
                    <div className="pro-confirm-spinner" />
                  </div>
                  <h3 className="pro-confirm-title">Submitting Payment...</h3>
                  <p className="pro-confirm-sub">Recording your payment details. This will only take a moment.</p>
                  <div className="pro-confirm-progress-track">
                    <div className="pro-confirm-progress-bar" style={{ width: "30%" }} />
                  </div>
                </>
              )}

              {/* Stage 2: Waiting for admin confirmation */}
              {verificationStage === 2 && depositStatus === "pending" && (
                <>
                  <div className="pro-confirm-icon-wrap">
                    <div className="pro-confirm-spinner" />
                  </div>
                  <h3 className="pro-confirm-title">Confirming Payment</h3>
                  <p className="pro-confirm-sub">
                    Your payment has been submitted successfully. We&apos;re verifying your deposit now — this usually takes a few minutes.
                  </p>
                  <div className="pro-confirm-progress-track">
                    <div className="pro-confirm-progress-bar" style={{ width: "60%", animation: "pulse-bar 2s ease-in-out infinite" }} />
                  </div>
                  <p style={{ fontSize: "0.78rem", color: "#64748b", fontWeight: 600, margin: 0, textAlign: "center" }}>
                    You can wait here or close this — your payment is recorded.
                  </p>
                </>
              )}

              {/* Stage 3: Confirmed! */}
              {verificationStage === 3 && (
                <>
                  <div className="pro-confirm-icon-wrap success">
                    <span style={{ fontSize: "2rem", color: "#22c55e", fontWeight: "bold" }}>✓</span>
                  </div>
                  <h3 className="pro-confirm-title">Payment Confirmed!</h3>
                  <p className="pro-confirm-sub">
                    Your {plan.name} plan is now active. Redirecting you to your dashboard...
                  </p>
                  <div className="pro-confirm-progress-track">
                    <div className="pro-confirm-progress-bar" style={{ width: "100%" }} />
                  </div>
                </>
              )}

              {/* Stage 4: Rejected */}
              {verificationStage === 4 && (
                <>
                  <div className="pro-confirm-icon-wrap" style={{ background: "rgba(239, 68, 68, 0.12)", borderColor: "#ef4444" }}>
                    <span style={{ fontSize: "1.8rem", color: "#ef4444" }}>✕</span>
                  </div>
                  <h3 className="pro-confirm-title">Payment Could Not Be Verified</h3>
                  <p className="pro-confirm-sub">
                    {depositError
                      ? depositError
                      : "We were unable to verify your payment. Please check the amount, network, and address, then try again."}
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center", marginTop: 4 }}>
                    <button
                      type="button"
                      className="pro-submit-payment-btn"
                      style={{ maxWidth: 220 }}
                      onClick={() => {
                        setStep(2);
                        setDepositError("");
                        setDepositId(null);
                        setDepositStatus(null);
                        setVerificationStage(0);
                      }}
                    >
                      ← Try Again
                    </button>
                    <button
                      type="button"
                      style={{
                        maxWidth: 220,
                        padding: "0.9rem 1.5rem",
                        borderRadius: 12,
                        fontFamily: "'Rajdhani', sans-serif",
                        fontWeight: 800,
                        fontSize: "0.88rem",
                        background: "rgba(255,255,255,0.08)",
                        border: "1px solid rgba(255,255,255,0.15)",
                        color: "#f8fafc",
                        cursor: "pointer",
                      }}
                      onClick={onClose}
                    >
                      Close
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}
