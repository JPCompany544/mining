"use client";

import React, { useState, useEffect, useRef, memo } from "react";
import Link from "next/link";
import { useMiningStore } from "./store/useMiningStore";
import { MINING_PLANS, MiningMode } from "./config/mining";
import PlanEmailModal from "./components/PlanEmailModal";
import WithdrawalModal from "./components/WithdrawalModal";
import UnpaidBanner from "./components/UnpaidBanner";
import RecentWithdrawalsSection from "./components/RecentWithdrawalsSection";
import { trackActivity } from "@/lib/activity/trackClient";

// FAQ item component - Memoized to prevent parent re-render propagation
const FaqItem = memo(function FaqItem({ question, answer }: { question: string; answer: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`faq-item${open ? ' open' : ''}`} onClick={() => setOpen(!open)}>
      <div className="faq-q">
        <span>{question}</span>
        <span className="faq-arrow">+</span>
      </div>
      <div className="faq-a">{answer}</div>
    </div>
  );
});
FaqItem.displayName = "FaqItem";

const FAQ_ITEMS = [
  {
    q: 'How does cloud mining work on Chukohash?',
    a: 'Chukohash allocates dedicated cloud GPU and ASIC nodes from our distributed datacenter clusters. You select your plan, connect your email, and our cloud infrastructure handles 100% of the hashing power remotely 24/7. No hardware or software installation required.',
  },
  {
    q: "Does mining use my device's resources?",
    a: "No. Your phone, laptop, or PC is not used for any computational work. All mining is performed entirely on our remote datacenter clusters. Your device simply displays the session dashboard — it won't heat up, slow down, or drain battery any more than browsing a regular website.",
  },
  {
    q: 'Why is there a cloud rig deposit fee?',
    a: 'Cloud mining requires dedicated ASIC and enterprise GPU clusters. Your deposit reserves server hardware, electricity, cooling, and high-bandwidth pool connection across our datacenters for your selected contract duration.',
  },
  {
    q: 'What are the mining plans and expected earnings?',
    a: 'We offer five transparent plans: Node Starter ($150, targeting $1,500 after 7 days), Cluster Rig ($300, targeting $3,000 after 7 days), Pro Cluster ($500 – $5,000, 35% for 3 weeks), Enterprise Farm ($5,000 – $20,000, 50% weekly for 3 weeks), and Quantum Titan ($20,000 – $50,000, 75% weekly for 3 weeks).',
  },
  {
    q: 'Why do you store data only in localStorage?',
    a: "Privacy is our core principle. By storing all session data exclusively in your browser's localStorage, we ensure zero server-side tracking. No accounts, no KYC, no cookies, no analytics. You control your data completely — clear your browser storage and it's gone forever.",
  },
  {
    q: 'What happens if I close the browser during mining?',
    a: "Your mining session runs entirely on our remote datacenter GPU clusters and proceeds continuously even if you close your browser, switch tabs, or disconnect. When mining is completed, your earnings are saved and the payout withdrawal modal automatically presents your next action.",
  },
  {
    q: 'How long is a mining session?',
    a: 'Each mining session runs for its selected 7-day cloud contract. You can monitor progress live or leave and return at any time. When finished, you are immediately notified to complete withdrawal.',
  },
  {
    q: 'What is a session code?',
    a: 'Each mining session is assigned a unique code (e.g. NX-A7K3-P9BW). This code identifies your session for payment processing. If you leave the site before paying the infrastructure fee, you can return later and use the session code to complete your withdrawal.',
  },
  {
    q: 'Which cryptocurrencies can I mine?',
    a: 'We support 14+ cryptocurrencies including Bitcoin (BTC), Ethereum (ETH), Solana (SOL), Toncoin (TON), Monero (XMR), Dogecoin (DOGE), TRON (TRX), Cardano (ADA), Polkadot (DOT), Tether (USDT), USD Coin (USDC), Litecoin (LTC), and Ripple (XRP).',
  },
  {
    q: 'How do I receive my mined crypto?',
    a: "After stopping your mining session, you'll be asked to enter your wallet address. Once you pay the infrastructure fee via deposit or WalletConnect, your mined earnings are automatically sent to your specified wallet within 2 network confirmations.",
  },
];

const PLAN_STAGE_META: Record<
  number,
  {
    summary: string;
    cooling: string;
    efficiency: string;
    image: string;
    anchor: string;
  }
> = {
  0: {
    summary:
      "Climate-controlled cold-aisle server corridors with dual-path fiber uplinks and 99.9% uptime SLA.",
    cooling: "Cold-Aisle Containment (18°C–22°C)",
    efficiency: "21.5 J/TH Air-Cooled ASIC",
    image: "/assets/infra/infra-starter.jpg",
    anchor: "/infrastructure#node-starter",
  },
  1: {
    summary:
      "High-density industrial warehouse rack rows with overhead 415V 3-phase busway power and 24/7 hot-swap crew.",
    cooling: "High-Airflow Warehouse Array",
    efficiency: "19.5 J/TH Precision Fleet",
    image: "/assets/infra/infra-warehouse.jpg",
    anchor: "/infrastructure#cluster-rig",
  },
  2: {
    summary:
      "Direct-to-chip closed-loop liquid-cooled ASIC blades engineered for zero thermal throttling under full load.",
    cooling: "Closed-Loop Liquid Manifolds",
    efficiency: "16.0 J/TH Hydro-Cooled",
    image: "/assets/infra/infra-liquid-bay.jpg",
    anchor: "/infrastructure#pro-cluster",
  },
  3: {
    summary:
      "Single-phase dielectric immersion pods with dedicated PDUs, telemetry API, and custom pool routing.",
    cooling: "Dielectric Fluid Immersion",
    efficiency: "Dedicated Bay Isolation",
    image: "/assets/infra/infra-facility.jpg",
    anchor: "/infrastructure#enterprise-farm",
  },
  4: {
    summary:
      "Substation-backed flagship campus with N+1 switchgear, adiabatic chiller yards, and on-site audit access.",
    cooling: "Adiabatic Chiller & Dry-Cooler Yard",
    efficiency: "Wholesale Megawatt Lock",
    image: "/assets/infra/infra-closeup.jpg",
    anchor: "/infrastructure#quantum-titan",
  },
};

export default function Home() {
  const nodesRef = useRef(17796);
  const hashRef = useRef(893.4);
  const onlineRef = useRef(5954);
  const touchStartXRef = useRef<number | null>(null);

  const [selectedPlanForModal, setSelectedPlanForModal] = useState<MiningMode | null>(null);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [activePlanSlide, setActivePlanSlide] = useState(0);

  const speedTier = useMiningStore((s) => s.speedTier);
  const setSpeedTier = useMiningStore((s) => s.setSpeedTier);
  const restoreSession = useMiningStore((s) => s.restoreSession);

  const activePlan = MINING_PLANS[Math.min(speedTier, MINING_PLANS.length - 1)] || MINING_PLANS[1];
  const currentStagePlan = MINING_PLANS[activePlanSlide] || MINING_PLANS[0];
  const currentStageMeta = PLAN_STAGE_META[activePlanSlide] || PLAN_STAGE_META[0];

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  // Background network stats ticker
  useEffect(() => {
    const updateStatsDom = () => {
      const elNodes = document.getElementById("statNodes");
      const elHash = document.getElementById("statHash");
      const elOnline = document.getElementById("statOnline");
      if (elNodes) elNodes.textContent = nodesRef.current.toLocaleString();
      if (elHash) elHash.textContent = `${hashRef.current.toFixed(0)} PH/s`;
      if (elOnline) elOnline.textContent = onlineRef.current.toLocaleString();
    };

    updateStatsDom();

    const interval = setInterval(() => {
      nodesRef.current += Math.random() > 0.5 ? 1 : -1;
      hashRef.current = +(hashRef.current + (Math.random() - 0.5) * 0.4).toFixed(1);
      onlineRef.current += Math.random() > 0.52 ? 1 : -1;
      updateStatsDom();
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  const handleSelectPlan = (plan: MiningMode) => {
    setSpeedTier(plan.tierIndex);
    setSelectedPlanForModal(plan);
    setIsEmailModalOpen(true);
    trackActivity("plan_click", `Selected ${plan.name} plan ($${plan.priceUsd.toLocaleString()})`, {
      plan: plan.name,
      priceUsd: plan.priceUsd,
      tierIndex: plan.tierIndex,
    });
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(
          "chukohash_selected_plan",
          JSON.stringify({
            name: plan.name,
            priceUsd: plan.priceUsd,
            tierIndex: plan.tierIndex,
            clickedAt: new Date().toISOString(),
          })
        );
      } catch {}
    }
  };

  return (
    <>
      {/* ─── HERO SECTION ─── */}
      <section className="hero">
        <div className="container">
          <div className="hero-content">
            {/* HERO LOGO */}
            <div className="hero-logo-mobile">
              <div className="hero-logo" id="heroLogo">
                <div className="hero-logo-ring r1"></div>
                <div className="hero-logo-ring r2"></div>
                <div className="hero-logo-core">
                  <div className="logo-svg">
                    <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <defs>
                        <linearGradient id="lg1" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#EC7505"></stop>
                          <stop offset="100%" stopColor="#ffae19"></stop>
                        </linearGradient>
                        <linearGradient id="lg2" x1="100%" y1="0%" x2="0%" y2="100%">
                          <stop offset="0%" stopColor="#EC7505" stopOpacity="0.3"></stop>
                          <stop offset="100%" stopColor="#ffae19" stopOpacity="0.3"></stop>
                        </linearGradient>
                      </defs>
                      <polygon points="100,15 175,55 175,135 100,175 25,135 25,55" stroke="url(#lg2)" strokeWidth="1.5" fill="none"></polygon>
                      <polygon points="100,35 155,65 155,125 100,155 45,125 45,65" stroke="url(#lg1)" strokeWidth="2" fill="rgba(236,117,5,0.03)"></polygon>
                      <line x1="100" y1="35" x2="100" y2="15" stroke="url(#lg1)" strokeWidth="1" opacity="0.5"></line>
                      <line x1="155" y1="65" x2="175" y2="55" stroke="url(#lg1)" strokeWidth="1" opacity="0.5"></line>
                      <line x1="155" y1="125" x2="175" y2="135" stroke="url(#lg1)" strokeWidth="1" opacity="0.5"></line>
                      <line x1="100" y1="155" x2="100" y2="175" stroke="url(#lg1)" strokeWidth="1" opacity="0.5"></line>
                      <line x1="45" y1="125" x2="25" y2="135" stroke="url(#lg1)" strokeWidth="1" opacity="0.5"></line>
                      <line x1="45" y1="65" x2="25" y2="55" stroke="url(#lg1)" strokeWidth="1" opacity="0.5"></line>
                      <rect x="75" y="72" width="50" height="50" rx="6" stroke="url(#lg1)" strokeWidth="2" fill="rgba(236,117,5,0.06)"></rect>
                      <line x1="85" y1="72" x2="85" y2="62" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="100" y1="72" x2="100" y2="62" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="115" y1="72" x2="115" y2="62" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="85" y1="122" x2="85" y2="132" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="100" y1="122" x2="100" y2="132" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="115" y1="122" x2="115" y2="132" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="75" y1="82" x2="65" y2="82" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="75" y1="97" x2="65" y2="97" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="75" y1="112" x2="65" y2="112" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="125" y1="82" x2="135" y2="82" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="125" y1="97" x2="135" y2="97" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <line x1="125" y1="112" x2="135" y2="112" stroke="var(--accent)" strokeWidth="1.5" opacity="0.6"></line>
                      <text x="100" y="103" textAnchor="middle" fontFamily="Orbitron" fontSize="18" fontWeight="900" fill="url(#lg1)">
                        CH
                      </text>
                    </svg>
                  </div>
                </div>
                <div className="orbit-coin" style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", animation: "18s linear 0s infinite normal none running orbit-0" }}>
                  <img src="/assets/icons/btc.svg" alt="BTC" onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} />
                </div>
                <div className="orbit-coin" style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", animation: "22s linear 0s infinite normal none running orbit-1" }}>
                  <img src="/assets/icons/eth.svg" alt="ETH" onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} />
                </div>
                <div className="orbit-coin" style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", animation: "26s linear 0s infinite normal none running orbit-2" }}>
                  <img src="/assets/icons/bnb.svg" alt="BNB" onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} />
                </div>
                <div className="orbit-coin" style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", animation: "30s linear 0s infinite normal none running orbit-3" }}>
                  <img src="/assets/icons/sol.svg" alt="SOL" onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} />
                </div>
                <div className="orbit-coin" style={{ left: "50%", top: "50%", transform: "translate(-50%, -50%)", animation: "34s linear 0s infinite normal none running orbit-4" }}>
                  <img src="/assets/icons/doge.svg" alt="DOGE" onError={(e) => { (e.currentTarget.parentElement as HTMLElement).style.display = "none"; }} />
                </div>
              </div>
            </div>

            <div className="hero-text">
              <h1>
                Harness <span className="gradient">Datacenter Power</span> For Cloud Mining
              </h1>
              <p>
                Deploy GPU-accelerated cloud mining across distributed datacenter clusters. Earn up to 75% weekly on 3-week and 1-month contracts. Zero local device resources used.
              </p>
              <div className="hero-actions">
                <a href="#plans" className="btn btn-primary">
                  Choose a Plan
                </a>
                <Link href="/dashboard" className="btn btn-outline">
                  Live Dashboard
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FULL-BLEED SLANTED TORN-EDGE INFRASTRUCTURE TEASER SECTION ─── */}
      <section id="infrastructure-teaser" className="infra-torn-section">
        {/* Top Slanted & Tattered Edge */}
        <div className="infra-torn-edge infra-torn-top" aria-hidden="true">
          <svg viewBox="0 0 1440 90" preserveAspectRatio="none">
            <path
              d="M0,0 L1440,0 L1440,26 L1392,31 L1340,24 L1285,34 L1230,28 L1175,38 L1115,32 L1060,42 L1005,36 L945,46 L890,41 L835,51 L780,45 L720,54 L665,49 L610,58 L555,53 L500,63 L445,57 L390,68 L335,62 L280,72 L225,66 L170,76 L115,71 L60,80 L0,74 Z"
              fill="#030712"
            />
          </svg>
        </div>

        {/* Blended Aerial Background */}
        <div className="infra-torn-bg" aria-hidden="true">
          <img
            src="/assets/infra/infra-facility.jpg"
            alt=""
            className="infra-torn-bg-img"
          />
          <div className="infra-torn-bg-veil" />
        </div>

        <div className="container infra-torn-inner fade-up visible">
          <div className="itc-content">
            <div className="editorial-kicker editorial-kicker-dark">
              <span className="editorial-rule" />
              PHYSICAL FLEET ARCHITECTURE
            </div>

            <h2 className="itc-title-dark">
              Inside Our 5-Tier Cloud Mining Infrastructure
            </h2>

            <p className="itc-desc-dark">
              Inspect the real physical facilities powering every contract—from climate-controlled Node Starter corridors and high-density Cluster Rig warehouses to liquid-cooled Pro blades and substation-backed immersion campuses.
            </p>

            <div className="itc-stats-row-light">
              <div className="itc-stat-light">
                <span className="itc-stat-label-light">Active Nodes</span>
                <span className="itc-stat-val-dark" id="statNodes">17,807</span>
              </div>
              <div className="itc-stat-light">
                <span className="itc-stat-label-light">Hash Power</span>
                <span className="itc-stat-val-dark" id="statHash" style={{ color: "#d97706" }}>890 PH/s</span>
              </div>
              <div className="itc-stat-light">
                <span className="itc-stat-label-light">Online</span>
                <span className="itc-stat-val-dark" id="statOnline" style={{ color: "#16a34a" }}>5,673</span>
              </div>
            </div>

            <div className="itc-actions">
              <Link
                href="/infrastructure"
                className="itc-cta-btn-dark"
                onClick={() => trackActivity("infra_click", "Clicked Explore Mining Infrastructure")}
              >
                Explore Mining Infrastructure &amp; Plans →
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Slanted & Tattered Edge */}
        <div className="infra-torn-edge infra-torn-bottom" aria-hidden="true">
          <svg viewBox="0 0 1440 90" preserveAspectRatio="none">
            <path
              d="M0,90 L1440,90 L1440,18 L1385,25 L1330,19 L1275,29 L1220,23 L1165,33 L1105,27 L1050,37 L995,31 L935,42 L880,36 L825,47 L770,41 L710,51 L655,45 L600,56 L545,50 L490,61 L435,55 L380,66 L325,60 L270,71 L215,65 L160,76 L105,70 L50,81 L0,75 Z"
              fill="#030712"
            />
          </svg>
        </div>
      </section>

      {/* ─── FULL-SCREEN 2027 CLOUD MINING PLANS STAGE ─── */}
      <section
        id="plans"
        className="plans-stage-section"
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current === null) return;
          const diff = touchStartXRef.current - e.changedTouches[0].clientX;
          if (diff > 45 && activePlanSlide < MINING_PLANS.length - 1) {
            setActivePlanSlide((s) => s + 1);
          } else if (diff < -45 && activePlanSlide > 0) {
            setActivePlanSlide((s) => s - 1);
          }
          touchStartXRef.current = null;
        }}
      >
        <div className="container plans-stage-container">
          {/* Top Header & Step Selector */}
          <div className="plans-stage-topbar">
            <div className="plans-stage-heading">
              <span className="plans-stage-eyebrow">CLOUD MINING CONTRACTS</span>
              <h2 className="plans-stage-title">Choose Your Allocation</h2>
            </div>

            <div className="plans-stage-tabs" role="tablist" aria-label="Select Mining Tier">
              {MINING_PLANS.map((plan, idx) => (
                <button
                  key={plan.id}
                  type="button"
                  role="tab"
                  aria-selected={activePlanSlide === idx}
                  className={`plans-stage-tab ${activePlanSlide === idx ? "active" : ""}`}
                  onClick={() => {
                    setActivePlanSlide(idx);
                    trackActivity("plan_slide", `Viewed tier tab: ${plan.name}`, { plan: plan.name, tierIndex: idx });
                  }}
                >
                  <span className="pst-num">0{idx + 1}</span>
                  <span className="pst-name">{plan.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Active Full-Screen Plan Card */}
          <div key={currentStagePlan.id} className="plans-stage-card">
            <div className="psc-left">
              <div className="psc-meta-row">
                <span className="psc-step-badge">TIER 0{activePlanSlide + 1} OF 0{MINING_PLANS.length}</span>
                {currentStagePlan.badge && (
                  <span className="psc-tier-tag">{currentStagePlan.badge}</span>
                )}
              </div>

              <h3 className="psc-name">{currentStagePlan.name}</h3>
              <p className="psc-summary">{currentStageMeta.summary}</p>

              {/* Calm 3-Metric Highlight Strip */}
              <div className="psc-metrics">
                <div className="psc-metric">
                  <span className="psc-metric-label">Deposit</span>
                  <span className="psc-metric-val">
                    {currentStagePlan.priceUsd === currentStagePlan.maxPriceUsd
                      ? `$${currentStagePlan.priceUsd.toLocaleString()}`
                      : `$${currentStagePlan.priceUsd.toLocaleString()} – $${currentStagePlan.maxPriceUsd.toLocaleString()}`}
                  </span>
                </div>
                <div className="psc-metric">
                  <span className="psc-metric-label">Return</span>
                  <span className="psc-metric-val psc-accent">{currentStagePlan.returnLabel}</span>
                </div>
                <div className="psc-metric">
                  <span className="psc-metric-label">Contract Term</span>
                  <span className="psc-metric-val">{currentStagePlan.durationLabel}</span>
                </div>
              </div>

              {/* Clean SVG Spec Rows (Zero Emojis) */}
              <div className="psc-specs">
                <div className="psc-spec-row">
                  <span className="psc-spec-key">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <rect x="2" y="3" width="20" height="6" rx="1.5" />
                      <rect x="2" y="15" width="20" height="6" rx="1.5" />
                      <line x1="6" y1="6" x2="6.01" y2="6" />
                      <line x1="6" y1="18" x2="6.01" y2="18" />
                    </svg>
                    Hardware
                  </span>
                  <span className="psc-spec-val">{currentStagePlan.rigHardware}</span>
                </div>

                <div className="psc-spec-row">
                  <span className="psc-spec-key">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
                    </svg>
                    Hashrate &amp; Efficiency
                  </span>
                  <span className="psc-spec-val">
                    {currentStagePlan.hashrateDisplay} · {currentStageMeta.efficiency}
                  </span>
                </div>

                <div className="psc-spec-row">
                  <span className="psc-spec-key">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
                    </svg>
                    Cooling &amp; Assets
                  </span>
                  <span className="psc-spec-val">
                    {currentStageMeta.cooling} ·{" "}
                    {currentStagePlan.allowedCoins.length >= 14
                      ? "All 14+ Tokens"
                      : `${currentStagePlan.allowedCoins.length} Top Coins`}
                  </span>
                </div>
              </div>

              <div className="psc-actions">
                <button
                  type="button"
                  className="psc-cta-btn"
                  onClick={() => handleSelectPlan(currentStagePlan)}
                >
                  Select {currentStagePlan.name} · ${currentStagePlan.priceUsd.toLocaleString()} →
                </button>
                <Link href={currentStageMeta.anchor} className="psc-infra-link">
                  View Facility Specs
                </Link>
              </div>
            </div>

            <div className="psc-right">
              <div className="psc-media-wrap">
                <img
                  src={currentStageMeta.image}
                  alt={`${currentStagePlan.name} Infrastructure`}
                  className="psc-media-img"
                />
                <div className="psc-media-caption">
                  <span>{currentStagePlan.hashrateDisplay}</span>
                  <span>{currentStageMeta.cooling}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Seamless Non-Blocking Front & Back Navigation Bar */}
          <div className="plans-stage-nav">
            <button
              type="button"
              className="psn-btn psn-prev"
              disabled={activePlanSlide === 0}
              onClick={() => setActivePlanSlide((s) => Math.max(0, s - 1))}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              <span>Previous Plan</span>
            </button>

            <div className="psn-dots" aria-label="Plan progress">
              {MINING_PLANS.map((plan, idx) => (
                <button
                  key={plan.id}
                  type="button"
                  aria-label={`Go to ${plan.name}`}
                  className={`psn-dot ${activePlanSlide === idx ? "active" : ""}`}
                  onClick={() => setActivePlanSlide(idx)}
                />
              ))}
            </div>

            {activePlanSlide < MINING_PLANS.length - 1 ? (
              <button
                type="button"
                className="psn-btn psn-next"
                onClick={() => {
                  const nextIdx = Math.min(MINING_PLANS.length - 1, activePlanSlide + 1);
                  setActivePlanSlide(nextIdx);
                  trackActivity("plan_slide", `Next tier: ${MINING_PLANS[nextIdx].name}`, {
                    plan: MINING_PLANS[nextIdx].name,
                  });
                }}
              >
                <span>Next: {MINING_PLANS[activePlanSlide + 1].name}</span>
                <svg
                  className="psn-arrow-anim"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                >
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </button>
            ) : (
              <a href="#advisor" className="psn-btn psn-next">
                <span>Need Guidance? Continue</span>
                <svg
                  className="psn-arrow-anim"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                >
                  <path d="M12 5v14M5 12l7 7 7-7" />
                </svg>
              </a>
            )}
          </div>
        </div>
      </section>

      {/* ─── DEDICATED ADVISOR / SUPPORT SECTION (FULL-BLEED MILKY) ─── */}
      <section id="advisor" className="advisor-section">
        <div className="container advisor-inner fade-up visible">
          <div className="advisor-content">
            <div className="editorial-kicker editorial-kicker-dark">
              <span className="editorial-rule" />
              DEDICATED CONCIERGE
            </div>

            <h2 className="advisor-title">
              Don&apos;t know which plan to choose?
            </h2>

            <p className="advisor-desc">
              Contact a dedicated advisor to help you navigate the process. Get personalized guidance on choosing the right deposit tier, setting up your wallet, and maximizing your weekly returns.
            </p>

            <div className="advisor-perks">
              <div className="advisor-perk">
                <span className="advisor-perk-icon">✓</span>
                <span>1-on-1 Plan Walkthrough</span>
              </div>
              <div className="advisor-perk">
                <span className="advisor-perk-icon">✓</span>
                <span>Step-by-Step Deposit Help</span>
              </div>
              <div className="advisor-perk">
                <span className="advisor-perk-icon">✓</span>
                <span>Instant Live Chat</span>
              </div>
            </div>

            <div className="advisor-actions">
              <a
                href="https://t.me/colinreyesmgt"
                target="_blank"
                rel="noopener noreferrer"
                className="advisor-cta-btn"
                style={{ textDecoration: "none" }}
                onClick={() => trackActivity("advisor_click", "Clicked Contact Dedicated Advisor (Telegram)")}
              >
                Contact Dedicated Advisor →
              </a>
            </div>
          </div>

          <div className="advisor-visual">
            <div className="advisor-image-frame">
              <img
                src="/assets/advisor.png"
                alt="Dedicated Chuko Mining Advisor"
                className="advisor-image"
              />
              <div className="advisor-floating-tag">
                <span className="advisor-tag-dot" />
                <div>
                  <div className="advisor-tag-title">Dedicated Plan Advisor</div>
                  <div className="advisor-tag-sub">Avg. response under 2 mins</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── RECENT VERIFIED WITHDRAWALS FEED ─── */}
      <RecentWithdrawalsSection />

      {/* ─── KNOWLEDGE / PRIVACY SECTION ─── */}
      <section id="privacy" className="knowledge-section">
        <div className="container">
          <div className="privacy-grid fade-up visible">
            <div className="privacy-visual hidden lg:flex">
              <div className="shield-wrap">
                <div className="shield-rings">
                  <div className="sr"></div>
                  <div className="sr"></div>
                  <div className="sr"></div>
                </div>
                <svg viewBox="0 0 200 240" fill="none">
                  <path d="M100 10 L185 50 L185 130 Q185 200 100 230 Q15 200 15 130 L15 50 Z" stroke="url(#sg)" strokeWidth="2" fill="rgba(236,117,5,0.03)"></path>
                  <path d="M80 125 L95 140 L125 105" stroke="#ffae19" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"></path>
                  <defs>
                    <linearGradient id="sg" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#EC7505"></stop>
                      <stop offset="100%" stopColor="#ffae19"></stop>
                    </linearGradient>
                  </defs>
                </svg>
              </div>
            </div>

            <div className="privacy-content">
              <span className="section-tag">// Zero-Knowledge Architecture</span>
              <h2>Your Privacy Is Not a Feature. It's the Foundation.</h2>
              <p>CHUKOHASH is built on a radical premise: your mining data belongs to you alone. We engineered our platform around session-based local storage — not because it was easy, but because it was right.</p>
              <p>Every session, every earning, every configuration lives exclusively in your browser's localStorage. No server databases. No user accounts. No KYC. No analytics. No cookies. Nothing leaves your machine.</p>

              <ul className="privacy-points">
                <li>
                  <span className="icon-check">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <path d="M5 13l4 4L19 7"></path>
                    </svg>
                  </span>
                  <div><strong>Anti-KYC by design</strong> — No identity documents, no personal data, no verification</div>
                </li>
                <li>
                  <span className="icon-check">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <path d="M5 13l4 4L19 7"></path>
                    </svg>
                  </span>
                  <div><strong>localStorage only</strong> — All data stored locally. Clear anytime, gone forever</div>
                </li>
                <li>
                  <span className="icon-check">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <path d="M5 13l4 4L19 7"></path>
                    </svg>
                  </span>
                  <div><strong>Zero tracking</strong> — No analytics, fingerprinting, cookies, or server logs</div>
                </li>
                <li>
                  <span className="icon-check">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                      <path d="M5 13l4 4L19 7"></path>
                    </svg>
                  </span>
                  <div><strong>Open architecture</strong> — Inspect the code yourself. What you see is what runs</div>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ─── PLATFORM CAPABILITIES SECTION ─── */}
      <section id="features" className="features-section">
        <div className="container">
          <div className="section-header fade-up visible">
            <span className="section-tag">// Platform Capabilities</span>
            <h2 className="section-title">Built for Serious Miners</h2>
          </div>
          <div className="features-grid fade-up visible">
            <div className="feature-card">
              <div className="feature-icon" style={{ background: 'rgba(0,232,255,0.08)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#00e8ff" strokeWidth="2">
                  <rect x="4" y="4" width="16" height="16" rx="2"></rect>
                  <path d="M9 9h6M9 12h6M9 15h4"></path>
                </svg>
              </div>
              <h3>GPU &amp; ASIC Clusters</h3>
              <p>Enterprise-grade GPU &amp; ASIC farms across multiple datacenters. No hardware purchases required.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon" style={{ background: 'rgba(108,92,231,0.08)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6c5ce7" strokeWidth="2">
                  <circle cx="12" cy="12" r="10"></circle>
                  <path d="M12 6v6l4 2"></path>
                </svg>
              </div>
              <h3>7-Day Cloud Contracts</h3>
              <p>Predictable 7-day cloud mining contracts delivering an exact 10× return on cluster power.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon" style={{ background: 'rgba(0,214,143,0.08)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#00d68f" strokeWidth="2">
                  <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"></path>
                </svg>
              </div>
              <h3>Multi-Chain Mining</h3>
              <p>Mine BTC, ETH, SOL, TON, XMR, DOGE, BNB, LTC, and more — switch instantly in your dashboard.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon" style={{ background: 'rgba(255,71,87,0.08)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ff4757" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
                </svg>
              </div>
              <h3>Zero Data Collection</h3>
              <p>No accounts, no KYC, no tracking. Full anonymity with localStorage-only architecture.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon" style={{ background: 'rgba(255,165,2,0.08)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffa502" strokeWidth="2">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
                </svg>
              </div>
              <h3>Instant Cloud Deployment</h3>
              <p>No installation, no config. Select your plan, enter your email, start cloud mining in seconds.</p>
            </div>
            <div className="feature-card">
              <div className="feature-icon" style={{ background: 'rgba(0,200,255,0.08)' }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#00c8ff" strokeWidth="2">
                  <circle cx="12" cy="12" r="3"></circle>
                  <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"></path>
                </svg>
              </div>
              <h3>Transparent Yield</h3>
              <p>Clear fixed &amp; tiered pricing: Node Starter ($150 → $1,500), Cluster Rig ($300 → $3,000), and Pro–Quantum tiers up to 75% weekly.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── HOW IT WORKS SECTION ─── */}
      <section id="howto" className="howto-section">
        <div className="container">
          <div className="section-header fade-up visible">
            <span className="section-tag">// Getting Started</span>
            <h2 className="section-title">How It Works</h2>
          </div>
          <div className="steps fade-up visible">
            <div className="step">
              <div className="step-num">01</div>
              <div className="step-content">
                <h3>Select a Plan</h3>
                <p>Choose from Node Starter ($150), Cluster Rig ($300), Pro Cluster ($500–$5,000), Enterprise Farm, or Quantum Titan</p>
              </div>
            </div>
            <div className="step">
              <div className="step-num">02</div>
              <div className="step-content">
                <h3>Enter Email</h3>
                <p>Provide your email to link your contract and receive instant settlement notifications</p>
              </div>
            </div>
            <div className="step">
              <div className="step-num">03</div>
              <div className="step-content">
                <h3>Dedicated Dashboard</h3>
                <p>Monitor your live mined balance, hashrate, and contract progression in real-time</p>
              </div>
            </div>
            <div className="step">
              <div className="step-num">04</div>
              <div className="step-content">
                <h3>Claim Payout</h3>
                <p>Once completed, withdraw your 10× mined balance directly to your private crypto wallet</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FAQ SECTION ─── */}
      <section id="faq" className="faq-section">
        <div className="container">
          <div className="section-header fade-up visible">
            <span className="section-tag">// FAQ</span>
            <h2 className="section-title">Frequently Asked Questions</h2>
          </div>
          <div className="faq-list fade-up visible">
            {FAQ_ITEMS.map((item, i) => (
              <FaqItem key={i} question={item.q} answer={item.a} />
            ))}
          </div>
        </div>
      </section>

      {/* Plan Email Modal */}
      <PlanEmailModal
        plan={selectedPlanForModal}
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
      />

      <WithdrawalModal />
      <UnpaidBanner />
    </>
  );
}
