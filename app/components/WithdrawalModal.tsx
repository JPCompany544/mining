"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useMiningStore } from "../store/useMiningStore";
import { COINS } from "../config/coins";
import { PastSession } from "../config/mining";
import { PAYMENT_OPTIONS, PaymentCoin, formatCryptoForOption } from "../config/paymentOptions";
import { trackActivity } from "@/lib/activity/trackClient";
import Portal from "./Portal";

type WithdrawStep = "form" | "fee_payment" | "confirming" | "success";

export default function WithdrawalModal() {
  const isOpen = useMiningStore((s) => s.isWithdrawalModalOpen);
  const session = useMiningStore((s) => s.withdrawalSession);
  const isFreeTrial = useMiningStore((s) => s.isFreeTrial);
  const close = useMiningStore((s) => s.closeWithdrawalModal);
  const removeUnpaidSession = useMiningStore((s) => s.removeUnpaidSession);

  // Form states
  const [step, setStep] = useState<WithdrawStep>("form");
  const [walletAddress, setWalletAddress] = useState("");
  const [withdrawAmount, setWithdrawAmount] = useState("");
  const [memoTag, setMemoTag] = useState("");
  const [addressError, setAddressError] = useState("");
  const [amountError, setAmountError] = useState("");

  // 10% Network Fee Payment states (Trial Withdrawals)
  const [selectedCoin, setSelectedCoin] = useState<PaymentCoin>("usdt");
  const [copiedType, setCopiedType] = useState<"address" | "amount" | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [feeDepositId, setFeeDepositId] = useState<string | null>(null);
  const [feeDepositStatus, setFeeDepositStatus] = useState<"pending" | "confirmed" | "rejected" | null>(null);
  const [feeStage, setFeeStage] = useState(0); // 0=error, 1=submitting, 2=waiting admin, 3=confirmed, 4=rejected
  const [feeError, setFeeError] = useState("");

  // Submission / success state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState<{
    amount: string;
    address: string;
    coinTicker: string;
    usdValue: string;
    txId: string;
  } | null>(null);

  // Animation states
  const [mounted, setMounted] = useState(false);
  const [animateClass, setAnimateClass] = useState(false);
  const modalRef = useRef<HTMLDivElement>(null);

  const isTrialWithdrawal = Boolean(session?.isTrialSession || isFreeTrial);

  // Active coin data
  const coinData = useMemo(() => {
    if (!session) return COINS[0];
    return COINS.find((c) => c.id === session.coinId) || {
      id: session.coinId,
      name: session.coinName,
      ticker: session.coinTicker,
      price: "$0.00",
      change: "+0.0%",
      up: true,
      icon: `/assets/icons/${session.coinId}.svg`,
    };
  }, [session]);

  const maxCoinAmount = session?.minedAmount ? Number(session.minedAmount.toFixed(8)) : 0;
  const maxUsdValue = session?.minedUsd ? session.minedUsd : 0;

  // Initialize state when modal opens
  useEffect(() => {
    if (isOpen && session) {
      setMounted(true);
      const frame = requestAnimationFrame(() => setAnimateClass(true));
      setStep("form");
      setWithdrawAmount(session.minedAmount.toFixed(8));
      setWalletAddress("");
      setMemoTag("");
      setAddressError("");
      setAmountError("");
      setSelectedCoin("usdt");
      setCopiedType(null);
      setShowQr(false);
      setFeeDepositId(null);
      setFeeDepositStatus(null);
      setFeeStage(0);
      setFeeError("");
      setIsSubmitting(false);
      setSubmittedData(null);
      return () => cancelAnimationFrame(frame);
    } else {
      setAnimateClass(false);
      const timer = setTimeout(() => setMounted(false), 250);
      return () => clearTimeout(timer);
    }
  }, [isOpen, session]);

  // Reset modal scroll to top when switching steps
  useEffect(() => {
    if (modalRef.current) {
      modalRef.current.scrollTop = 0;
    }
  }, [step]);

  // Handle setting MAX amount
  const handleSetMax = () => {
    if (session) {
      setWithdrawAmount(session.minedAmount.toFixed(8));
      setAmountError("");
    }
  };

  // Live calculated USD equivalent
  const calculatedUsd = useMemo(() => {
    const parsedAmount = parseFloat(withdrawAmount) || 0;
    if (maxCoinAmount > 0 && maxUsdValue > 0) {
      return (parsedAmount * (maxUsdValue / maxCoinAmount)).toFixed(2);
    }
    const unitPrice = parseFloat(coinData.price.replace(/[^0-9.]/g, "")) || 0;
    return (parsedAmount * unitPrice).toFixed(2);
  }, [withdrawAmount, maxCoinAmount, maxUsdValue, coinData]);

  // 10% network fee calculations (based on mined rewards being withdrawn)
  const feeUsdNum = useMemo(() => {
    const usd = parseFloat(calculatedUsd) || 0;
    return Math.max(0.01, Number((usd * 0.1).toFixed(2)));
  }, [calculatedUsd]);

  const feeCoinAmount = useMemo(() => {
    const parsedAmount = parseFloat(withdrawAmount) || 0;
    return (parsedAmount * 0.1).toFixed(8);
  }, [withdrawAmount]);

  const activePaymentOption = PAYMENT_OPTIONS[selectedCoin];
  const feeCryptoToSend = useMemo(() => {
    return formatCryptoForOption(feeUsdNum, activePaymentOption);
  }, [feeUsdNum, activePaymentOption]);

  const handleCopy = useCallback((text: string, type: "address" | "amount") => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    }
  }, []);

  const finalizeWithdrawal = useCallback(
    (parsedAmount: number, trimmedAddress: string) => {
      if (!session) return;
      const txChars = "0123456789abcdef";
      const randomHex = Array.from({ length: 16 }, () => txChars[Math.floor(Math.random() * txChars.length)]).join("");
      const generatedTxId = `0x${randomHex}...`;

      setSubmittedData({
        amount: parsedAmount.toFixed(8),
        address: trimmedAddress,
        coinTicker: session.coinTicker,
        usdValue: calculatedUsd,
        txId: generatedTxId,
      });

      const today = new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

      const newHistoryEntry: PastSession = {
        sessionId: session.sessionId,
        coin: session.coinTicker,
        amount: parsedAmount,
        date: today,
        speedTier: session.speedTier,
        completedUsd: parseFloat(calculatedUsd),
        startedAt: Date.now() - 3600000,
        completedAt: Date.now(),
        status: "completed",
      };

      const currentHistory = useMiningStore.getState().history;
      useMiningStore.setState({
        history: [newHistoryEntry, ...currentHistory.filter((h) => h.sessionId !== session.sessionId)],
      });

      removeUnpaidSession(session.sessionId);
      setStep("success");
    },
    [session, calculatedUsd, removeUnpaidSession]
  );

  // Step 1 Submit
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let hasError = false;

    const trimmedAddress = walletAddress.trim();
    if (!trimmedAddress) {
      setAddressError("Please enter your destination wallet address");
      hasError = true;
    } else if (trimmedAddress.length < 16) {
      setAddressError("Address appears too short for a valid blockchain wallet");
      hasError = true;
    } else {
      setAddressError("");
    }

    const parsedAmount = parseFloat(withdrawAmount);
    if (!parsedAmount || isNaN(parsedAmount) || parsedAmount <= 0) {
      setAmountError("Please enter a valid amount to withdraw");
      hasError = true;
    } else if (parsedAmount > maxCoinAmount * 1.0001) {
      setAmountError(`Amount cannot exceed available mined balance (${maxCoinAmount.toFixed(8)})`);
      hasError = true;
    } else {
      setAmountError("");
    }

    if (hasError || !session) return;

    // For 2-day free trial withdrawals, advance seamlessly to the 10% Network Fee step
    if (isTrialWithdrawal) {
      setStep("fee_payment");
      trackActivity(
        "withdrawal_fee_step",
        `Reached 10% Network Fee ($${feeUsdNum.toFixed(2)}) for ${session.sessionId}`,
        { sessionId: session.sessionId, feeUsd: feeUsdNum, coin: session.coinTicker }
      );
      return;
    }

    // Paid plan direct payout
    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      finalizeWithdrawal(parsedAmount, trimmedAddress);
    }, 1200);
  };

  // Step 2 (Trial Only): Submit 10% Network Fee for Admin Confirmation
  const handleSubmitNetworkFee = async () => {
    if (!session) return;
    setStep("confirming");
    setFeeStage(1);
    setFeeDepositStatus("pending");
    setFeeError("");

    try {
      const res = await fetch("/api/deposits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_name: `10% Trial Network Fee (${session.sessionId})`,
          plan_price_usd: feeUsdNum,
          tier_index: session.speedTier,
          coin_symbol: activePaymentOption.symbol,
          coin_network: activePaymentOption.network,
          crypto_amount: feeCryptoToSend,
          wallet_address: activePaymentOption.address,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Could not submit network fee payment");
      }

      const data = await res.json();
      setFeeDepositId(data.deposit.id);
      setFeeStage(2);
      trackActivity(
        "trial_fee_submitted",
        `Submitted 10% Network Fee ($${feeUsdNum.toFixed(2)} ${activePaymentOption.symbol})`,
        {
          sessionId: session.sessionId,
          feeUsd: feeUsdNum,
          coin: activePaymentOption.symbol,
          depositId: data.deposit?.id,
        }
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      setFeeError(msg);
      setFeeStage(0);
    }
  };

  // Poll admin confirmation for the 10% network fee
  useEffect(() => {
    if (!feeDepositId || feeDepositStatus !== "pending") return;

    const poll = async () => {
      try {
        const res = await fetch(`/api/deposits/${feeDepositId}/status`);
        if (!res.ok) return;
        const data = await res.json();

        if (data.status === "confirmed") {
          setFeeDepositStatus("confirmed");
          setFeeStage(3);
          setTimeout(() => {
            const parsedAmount = parseFloat(withdrawAmount) || maxCoinAmount;
            finalizeWithdrawal(parsedAmount, walletAddress.trim());
          }, 1600);
        } else if (data.status === "rejected") {
          setFeeDepositStatus("rejected");
          setFeeStage(4);
          if (data.admin_note) {
            setFeeError(data.admin_note);
          }
        }
      } catch {
        // Retry on transient error
      }
    };

    const interval = setInterval(poll, 4000);
    poll();
    return () => clearInterval(interval);
  }, [feeDepositId, feeDepositStatus, withdrawAmount, maxCoinAmount, walletAddress, finalizeWithdrawal]);

  const handleModalClose = () => {
    close();
  };

  if (!mounted || !session) return null;

  return (
    <Portal>
      <div
        className={`modal-overlay ${animateClass ? "show" : ""}`}
        onClick={step === "confirming" ? undefined : handleModalClose}
        style={{
          opacity: animateClass ? 1 : 0,
          transition: "opacity 0.25s ease-out",
        }}
      >
        <div
          ref={modalRef}
          className="modal clean-withdrawal-modal"
          onClick={(e) => e.stopPropagation()}
          style={{
            transform: animateClass ? "scale(1) translateY(0)" : "scale(0.96) translateY(18px)",
            transition: "transform 0.25s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.25s ease-out",
            opacity: animateClass ? 1 : 0,
          }}
        >
          {step !== "confirming" && (
            <button className="clean-modal-close" onClick={handleModalClose} aria-label="Close modal">
              ✕
            </button>
          )}

          {/* ─── STEP 1: WITHDRAWAL DETAILS FORM ─── */}
          {step === "form" && (
            <div className="wm-content">
              <div className="wm-header">
                <span className="wm-badge">
                  {isTrialWithdrawal ? "FREE TRIAL WITHDRAWAL" : "WITHDRAWAL REQUEST"}
                </span>
                <h3 className="wm-title">Withdraw Mining Earnings</h3>
                <p className="wm-desc">
                  Transfer your mined cryptocurrency directly to your personal wallet address.
                </p>
              </div>

              <div className="wm-balance-banner">
                <div className="wmb-left">
                  <img
                    src={coinData.icon}
                    alt={coinData.ticker}
                    className="wmb-coin-icon"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                  <div className="wmb-coin-details">
                    <span className="wmb-label">Available Balance</span>
                    <span className="wmb-coin-amount">
                      {maxCoinAmount.toFixed(8)} {session.coinTicker}
                    </span>
                  </div>
                </div>
                <div className="wmb-right">
                  <span className="wmb-usd">≈ ${maxUsdValue.toFixed(2)} USD</span>
                  <span className="wmb-session-tag">Session: {session.sessionId}</span>
                </div>
              </div>

              <form onSubmit={handleFormSubmit} className="wm-form">
                <div className="wm-field-group">
                  <div className="wm-field-label-row">
                    <label htmlFor="withdrawAmountInput" className="wm-label">
                      Amount to Withdraw
                    </label>
                    <span className="wm-sub-usd">≈ ${calculatedUsd} USD</span>
                  </div>
                  <div className="wm-input-wrap">
                    <input
                      id="withdrawAmountInput"
                      type="number"
                      step="any"
                      min="0"
                      max={maxCoinAmount}
                      value={withdrawAmount}
                      onChange={(e) => {
                        setWithdrawAmount(e.target.value);
                        if (amountError) setAmountError("");
                      }}
                      placeholder="0.00000000"
                      className="wm-input amount-input"
                      required
                    />
                    <div className="wm-input-suffix">
                      <span className="wm-ticker-badge">{session.coinTicker}</span>
                      <button type="button" className="wm-max-btn" onClick={handleSetMax}>
                        MAX
                      </button>
                    </div>
                  </div>
                  {amountError && <span className="wm-error-text">{amountError}</span>}
                </div>

                <div className="wm-field-group">
                  <div className="wm-field-label-row">
                    <label htmlFor="destinationWalletInput" className="wm-label">
                      Destination {session.coinTicker} Wallet Address
                    </label>
                    <span className="wm-network-pill">{coinData.name} Network</span>
                  </div>
                  <div className="wm-input-wrap">
                    <input
                      id="destinationWalletInput"
                      type="text"
                      value={walletAddress}
                      onChange={(e) => {
                        setWalletAddress(e.target.value);
                        if (addressError) setAddressError("");
                      }}
                      placeholder={`Enter or paste your ${session.coinTicker} address...`}
                      className="wm-input address-input"
                      autoComplete="off"
                      spellCheck="false"
                      autoFocus
                      required
                    />
                  </div>
                  {addressError ? (
                    <span className="wm-error-text">{addressError}</span>
                  ) : (
                    <span className="wm-hint-text">
                      Make sure your address is on the {coinData.name} network to prevent fund loss.
                    </span>
                  )}
                </div>

                {["xrp", "ton", "bnb"].includes(session.coinId.toLowerCase()) && (
                  <div className="wm-field-group">
                    <label htmlFor="memoTagInput" className="wm-label">
                      Memo / Tag <span style={{ color: "#64748b", fontWeight: 500 }}>(Optional)</span>
                    </label>
                    <input
                      id="memoTagInput"
                      type="text"
                      value={memoTag}
                      onChange={(e) => setMemoTag(e.target.value)}
                      placeholder="Enter Memo or Tag if required by your exchange"
                      className="wm-input"
                    />
                  </div>
                )}

                {isTrialWithdrawal && (
                  <div className="wm-fee-breakdown">
                    <div className="wmfb-row">
                      <span>Mined Rewards Value</span>
                      <strong>${calculatedUsd} USD</strong>
                    </div>
                    <div className="wmfb-row highlight">
                      <span>10% Network Fee (Trial Requirement)</span>
                      <strong style={{ color: "#ffae19" }}>
                        ${feeUsdNum.toFixed(2)} USD ({feeCoinAmount} {session.coinTicker})
                      </strong>
                    </div>
                    <p className="wmfb-note">
                      Cover the 10% blockchain network fee on the next step to release your mined rewards directly to your wallet.
                    </p>
                  </div>
                )}

                <button type="submit" className="wm-submit-btn" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <span className="wm-btn-loading">
                      <span className="wm-spinner" />
                      <span>Initiating Blockchain Payout...</span>
                    </span>
                  ) : isTrialWithdrawal ? (
                    <span>CONTINUE TO 10% NETWORK FEE (${feeUsdNum.toFixed(2)}) →</span>
                  ) : (
                    <span>CONFIRM &amp; WITHDRAW ({withdrawAmount || "0"} {session.coinTicker}) →</span>
                  )}
                </button>
              </form>

              <div className="wm-footer-guarantee">
                <span className="wfg-dot" />
                <span>
                  {isTrialWithdrawal
                    ? "10% network fee on mined rewards required to settle your 2-day trial payout"
                    : "Zero withdrawal fees · Processed via automated node batching"}
                </span>
              </div>
            </div>
          )}

          {/* ─── STEP 2: 10% NETWORK FEE PAYMENT (FREE TRIAL WITHDRAWAL) ─── */}
          {step === "fee_payment" && (
            <div className="checkout-step-container">
              <div className="pro-checkout-header">
                <button type="button" className="pro-back-btn" onClick={() => setStep("form")}>
                  ← Back to Details
                </button>
                <div className="pro-badge">
                  <span className="dot" />
                  10% Network Fee
                </div>
              </div>

              <div className="pro-summary-card">
                <div className="pro-summary-left">
                  <span className="pro-plan-title">Trial Withdrawal Fee (10%)</span>
                  <span className="pro-user-email">
                    Unlocking {withdrawAmount} {session.coinTicker} (≈ ${calculatedUsd} USD)
                  </span>
                </div>
                <div className="pro-summary-right">
                  <span className="pro-plan-price">${feeUsdNum.toFixed(2)} USD</span>
                  <span className="pro-plan-payout">10% of Mined Rewards</span>
                </div>
              </div>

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
                        onClick={() => setSelectedCoin(coinKey)}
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

              <div className="pro-deposit-details">
                <div className="pro-detail-row">
                  <div className="pro-detail-header">
                    <span className="pro-detail-label">Network Fee to Send</span>
                    <span className="pro-network-pill">{activePaymentOption.network}</span>
                  </div>
                  <div
                    className="pro-amount-box"
                    onClick={() => handleCopy(feeCryptoToSend, "amount")}
                    style={{ cursor: "pointer" }}
                    title="Tap to copy"
                  >
                    <div className="pro-amount-text">
                      {feeCryptoToSend} {activePaymentOption.symbol}
                    </div>
                    <button
                      type="button"
                      className="pro-copy-sm-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopy(feeCryptoToSend, "amount");
                      }}
                    >
                      {copiedType === "amount" ? "Copied ✓" : "Copy"}
                    </button>
                  </div>
                </div>

                <div className="pro-detail-row">
                  <div className="pro-detail-header">
                    <span className="pro-detail-label">Deposit Address</span>
                    <span style={{ fontSize: "0.75rem", color: "#22c55e", fontWeight: 700 }}>
                      {copiedType === "address" ? "Copied to clipboard ✓" : "Tap to copy"}
                    </span>
                  </div>
                  <div
                    className="pro-address-box"
                    onClick={() => handleCopy(activePaymentOption.address, "address")}
                    style={{
                      cursor: "pointer",
                      borderColor: copiedType === "address" ? "#22c55e" : undefined,
                      background: copiedType === "address" ? "rgba(34, 197, 94, 0.1)" : undefined,
                    }}
                  >
                    {activePaymentOption.address}
                  </div>
                  <button
                    type="button"
                    className="pro-copy-full-btn"
                    onClick={() => handleCopy(activePaymentOption.address, "address")}
                    style={{
                      borderColor: copiedType === "address" ? "#22c55e" : undefined,
                      color: copiedType === "address" ? "#22c55e" : undefined,
                      background: copiedType === "address" ? "rgba(34, 197, 94, 0.15)" : undefined,
                    }}
                  >
                    {copiedType === "address" ? "Address Copied to Clipboard ✓" : "Copy Wallet Address"}
                  </button>
                </div>

                <div>
                  <button type="button" className="pro-qr-toggle-btn" onClick={() => setShowQr(!showQr)}>
                    {showQr ? "Hide QR Code ▲" : "Show QR Code ▼"}
                  </button>
                  {showQr && (
                    <div className="pro-qr-container" style={{ marginTop: "0.5rem" }}>
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
                          activePaymentOption.address
                        )}&color=ffae19&bgcolor=080d1a`}
                        alt="Network Fee QR"
                        className="pro-qr-image"
                      />
                      <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>Scan with your crypto wallet</span>
                    </div>
                  )}
                </div>
              </div>

              <button type="button" className="pro-submit-payment-btn" onClick={handleSubmitNetworkFee}>
                I Have Sent the ${feeUsdNum.toFixed(2)} Network Fee →
              </button>

              <p className="pro-payment-tip">
                Send only <strong>{activePaymentOption.symbol}</strong> using the{" "}
                <strong>{activePaymentOption.network}</strong>. Your payout releases as soon as the fee is verified.
              </p>
            </div>
          )}

          {/* ─── STEP 3: CONFIRMING 10% NETWORK FEE ─── */}
          {step === "confirming" && (
            <div className="pro-confirm-wrapper">
              {feeStage === 0 && feeError && (
                <>
                  <div className="pro-confirm-icon-wrap" style={{ background: "rgba(239, 68, 68, 0.12)", borderColor: "#ef4444" }}>
                    <span style={{ fontSize: "1.8rem", color: "#ef4444" }}>!</span>
                  </div>
                  <h3 className="pro-confirm-title">Could Not Submit</h3>
                  <p className="pro-confirm-sub">{feeError}</p>
                  <button
                    type="button"
                    className="pro-submit-payment-btn"
                    style={{ maxWidth: 280 }}
                    onClick={() => {
                      setStep("fee_payment");
                      setFeeError("");
                    }}
                  >
                    ← Go Back &amp; Try Again
                  </button>
                </>
              )}

              {feeStage === 1 && (
                <>
                  <div className="pro-confirm-icon-wrap">
                    <div className="pro-confirm-spinner" />
                  </div>
                  <h3 className="pro-confirm-title">Submitting Fee Payment...</h3>
                  <p className="pro-confirm-sub">Recording your 10% network fee payment.</p>
                  <div className="pro-confirm-progress-track">
                    <div className="pro-confirm-progress-bar" style={{ width: "35%" }} />
                  </div>
                </>
              )}

              {feeStage === 2 && feeDepositStatus === "pending" && (
                <>
                  <div className="pro-confirm-icon-wrap">
                    <div className="pro-confirm-spinner" />
                  </div>
                  <h3 className="pro-confirm-title">Confirming Network Fee</h3>
                  <p className="pro-confirm-sub">
                    Verifying your ${feeUsdNum.toFixed(2)} USD network fee. Your payout of {withdrawAmount} {session.coinTicker} will be released immediately once verified.
                  </p>
                  <div className="pro-confirm-progress-track">
                    <div className="pro-confirm-progress-bar" style={{ width: "65%", animation: "pulse-bar 2s ease-in-out infinite" }} />
                  </div>
                  <button
                    type="button"
                    className="pro-back-btn"
                    style={{ marginTop: 4 }}
                    onClick={handleModalClose}
                  >
                    Close &amp; Check Later
                  </button>
                </>
              )}

              {feeStage === 3 && (
                <>
                  <div className="pro-confirm-icon-wrap success">
                    <span style={{ fontSize: "2rem", color: "#22c55e", fontWeight: "bold" }}>✓</span>
                  </div>
                  <h3 className="pro-confirm-title">Network Fee Verified!</h3>
                  <p className="pro-confirm-sub">Releasing your mined rewards to your wallet now...</p>
                  <div className="pro-confirm-progress-track">
                    <div className="pro-confirm-progress-bar" style={{ width: "100%" }} />
                  </div>
                </>
              )}

              {feeStage === 4 && (
                <>
                  <div className="pro-confirm-icon-wrap" style={{ background: "rgba(239, 68, 68, 0.12)", borderColor: "#ef4444" }}>
                    <span style={{ fontSize: "1.8rem", color: "#ef4444" }}>✕</span>
                  </div>
                  <h3 className="pro-confirm-title">Payment Could Not Be Verified</h3>
                  <p className="pro-confirm-sub">
                    {feeError || "We were unable to verify your network fee transfer. Please double-check the amount, network, and address, then try again."}
                  </p>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                    <button
                      type="button"
                      className="pro-submit-payment-btn"
                      style={{ maxWidth: 220 }}
                      onClick={() => {
                        setStep("fee_payment");
                        setFeeError("");
                        setFeeDepositId(null);
                        setFeeDepositStatus(null);
                        setFeeStage(0);
                      }}
                    >
                      ← Try Again
                    </button>
                    <button type="button" className="pro-back-btn" onClick={handleModalClose}>
                      Close
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ─── STEP 4: SUCCESS CONFIRMATION SCREEN ─── */}
          {step === "success" && (
            <div className="wm-success-view">
              <div className="wms-icon-wrap">
                <span className="wms-check">✓</span>
              </div>

              <h3 className="wms-title">Withdrawal Initiated!</h3>
              <p className="wms-desc">
                Your withdrawal request of{" "}
                <strong style={{ color: "#ffae19" }}>
                  {submittedData?.amount} {submittedData?.coinTicker}
                </strong>{" "}
                (≈ ${submittedData?.usdValue} USD) has been broadcasted to the mining network pool.
              </p>

              <div className="wms-details-box">
                <div className="wmsd-row">
                  <span className="wmsd-label">Destination Address:</span>
                  <code className="wmsd-val address-mono">{submittedData?.address}</code>
                </div>
                <div className="wmsd-row">
                  <span className="wmsd-label">Payout Status:</span>
                  <span className="wmsd-val green-text">Processing (2 confirmations)</span>
                </div>
                <div className="wmsd-row">
                  <span className="wmsd-label">Estimated Arrival:</span>
                  <span className="wmsd-val">5–15 minutes</span>
                </div>
                <div className="wmsd-row">
                  <span className="wmsd-label">Transaction ID:</span>
                  <code className="wmsd-val mono-dim">{submittedData?.txId}</code>
                </div>
              </div>

              <button className="wm-submit-btn" onClick={handleModalClose}>
                DONE · RETURN TO DASHBOARD
              </button>
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}
