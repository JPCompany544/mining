"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { MINING_PLANS, MiningMode } from "../config/mining";
import PlanEmailModal from "../components/PlanEmailModal";
import { useMiningStore } from "../store/useMiningStore";
import { trackActivity } from "@/lib/activity/trackClient";

interface InfraTier {
  id: string;
  step: string;
  tierIndex: number;
  image: string;
  imageAlt: string;
  imageLabel: string;
  pairedTier: string;
  headline: string;
  paragraphs: string[];
  telemetry: { label: string; value: string }[];
  ctaLabel: string;
}

const INFRA_TIERS: InfraTier[] = [
  {
    id: "node-starter",
    step: "01",
    tierIndex: 0,
    image: "/assets/infra/infra-starter.jpg",
    imageAlt: "Node Starter — Symmetrical Corridor Perspective",
    imageLabel: "Symmetrical Corridor Perspective",
    pairedTier: "Node Starter ($150 | 7-Day Contract | $1,500 Return)",
    headline: "Enterprise-Grade Compute, Accessible From Day One.",
    paragraphs: [
      "Step directly onto the primary compute floor without the noise, heat, or hardware management of running physical rigs at home. Every Starter Node allocation runs inside climate-controlled, high-security server corridors engineered for continuous 24/7 operation. Cold-aisle containment channels filtered, temperature-regulated air straight into the intake fans of next-generation ASIC units, preventing thermal throttling and keeping hash delivery flat around the clock.",
      "Behind the symmetrical rows of locked steel racks sits a fully redundant network backbone with dual fiber uplinks and sub-millisecond stratum routing to top global mining pools. Whether you are deploying 10 TH/s to benchmark live pool payouts or scaling up to 140 TH/s for steady daily accumulation, your allocation is isolated, monitored in real time, and backed by automated failover protection. You get institutional-grade stability, transparent daily electricity deductions, and instant dashboard telemetry from the moment your contract goes live.",
    ],
    telemetry: [
      { label: "Cooling Architecture", value: "Cold-Aisle Containment (18°C–22°C intake target)" },
      { label: "Hardware Efficiency", value: "21.5 J/TH Air-Cooled ASIC Fleet" },
      { label: "Network SLA", value: "Dual-Path Fiber + 99.9% Uptime Guarantee" },
    ],
    ctaLabel: "Deploy Node Starter →",
  },
  {
    id: "cluster-rig",
    step: "02",
    tierIndex: 1,
    image: "/assets/infra/infra-warehouse.jpg",
    imageAlt: "Industrial Warehouse Rack Rows — Elevated Wide Angle",
    imageLabel: "Industrial Warehouse Rack Rows",
    pairedTier: "Cluster Rig ($300 | 7-Day Contract | $3,000 Return)",
    headline: "High-Density Warehouse Scale Built for Continuous Output.",
    paragraphs: [
      "Real cloud mining performance comes down to density, airflow volume, and power distribution at scale. Our main warehouse halls house thousands of synchronized ASIC miners arranged in precision-engineered rack rows, designed to move massive volumes of air across tightly packed hashboards while keeping energy overhead low. Heavy-duty busbar power delivery runs overhead along every row, eliminating voltage drop and ensuring every machine operates at peak clock stability.",
      "Pro Rack contracts tap directly into this high-efficiency warehouse tier—giving active miners 450 TH/s with lower joules-per-terahash consumption and reduced daily maintenance costs. Automated environmental sensors track ambient humidity, exhaust temperatures, and per-rack amperage every second, allowing our on-site engineering crew to swap or service individual units before minor issues ever touch your hashrate curve.",
    ],
    telemetry: [
      { label: "Power Delivery", value: "Overhead Industrial Busway (415V 3-Phase Distribution)" },
      { label: "Hardware Efficiency", value: "19.5 J/TH High-Airflow ASIC Array" },
      { label: "Maintenance Protocol", value: "24/7 On-Site NOC & Hot-Swap Technician Crew" },
    ],
    ctaLabel: "Deploy Cluster Rig →",
  },
  {
    id: "pro-cluster",
    step: "03",
    tierIndex: 2,
    image: "/assets/infra/infra-liquid-bay.jpg",
    imageAlt: "Liquid-Cooled ASIC Hardware Bay — Coolant Lines & Blades",
    imageLabel: "Liquid-Cooled ASIC Hardware Bay",
    pairedTier: "Pro Cluster ($500 – $5,000 | 3-Week Contract | 35% Return)",
    headline: "Closed-Loop Liquid Cooling for Zero Thermal Throttling.",
    paragraphs: [
      "Air cooling hits a physical wall when ambient temperatures climb or hardware density pushes into the megawatt range. Our Scale Cluster tier eliminates that bottleneck by shifting compute onto direct-to-chip, closed-loop liquid-cooled ASIC bays. Color-coded supply and return manifolds circulate chilled coolant directly across custom cold plates mounted on every hashboard, pulling heat away from the silicon chips far faster than fans ever could.",
      "Because chip junction temperatures stay locked in an optimal operating window regardless of outside weather conditions, liquid-cooled rigs sustain higher clock speeds, submit more valid shares per hour, and consume significantly less parasitic fan power. With 400 TH/s to 1.6 PH/s over a 90-day term, Scale Cluster gives serious operators superior power-to-hash efficiency (16.0 J/TH) and rock-solid performance across extended difficulty cycles.",
    ],
    telemetry: [
      { label: "Thermal Transfer", value: "Direct-to-Chip Closed-Loop Liquid Manifolds" },
      { label: "Hardware Efficiency", value: "16.0 J/TH Hydro-Cooled ASIC Blades" },
      { label: "Thermal Gain", value: "Up to 35% Lower Chip Operating Temperatures vs. Air" },
    ],
    ctaLabel: "Deploy Pro Cluster →",
  },
  {
    id: "enterprise-farm",
    step: "04",
    tierIndex: 3,
    image: "/assets/infra/infra-facility.jpg",
    imageAlt: "Data Center Exterior & Cooling Yard — Wide Aerial Facility View",
    imageLabel: "Data Center Exterior & Cooling Yard",
    pairedTier: "Enterprise Farm ($5,000 – $20,000 | 21-Day Contract | 1.7 PH/s – 4.5 PH/s)",
    headline: "Submerged Immersion Engineering & Dedicated Pod Isolation.",
    paragraphs: [
      "At the institutional level, hardware longevity and electrical purity define net profitability. Inside our immersion tanks, high-density ASIC boards are completely submerged in crystal-clear, non-conductive dielectric fluid. Stripped of dust, oxidation, humidity, and mechanical fan vibration, the silicon operates in a silent, thermally uniform bath where heat is transferred directly into the fluid and cycled out through industrial plate heat exchangers.",
      "Institutional Pod clients reserve 1.7 PH/s to 4.5 PH/s on isolated immersion bays backed by dedicated Power Distribution Units (PDUs) and multi-quarter kWh rate locks. Alongside hardware-level resilience, this tier unlocks granular API telemetry—giving treasury teams and high-volume miners sub-minute hash verification, custom stratum pool routing, and priority engineering support across a 180-day operational window.",
    ],
    telemetry: [
      { label: "Immersion Medium", value: "Single-Phase Non-Conductive Dielectric Fluid" },
      { label: "Allocation Scope", value: "1.7 PH/s – 4.5 PH/s Dedicated Bay Capacity" },
      { label: "Controls & Reporting", value: "Real-Time Telemetry API + Custom Pool Routing" },
    ],
    ctaLabel: "Deploy Enterprise Farm →",
  },
  {
    id: "quantum-titan",
    step: "05",
    tierIndex: 4,
    image: "/assets/infra/infra-closeup.jpg",
    imageAlt: "Liquid-Cooled ASIC Hardware Bay — Close-Up Hardware Detail",
    imageLabel: "Immersion & Hydro Hardware Detail",
    pairedTier: "Quantum Titan ($20,000 – $50,000 | 3-Week Contract | 5.0+ PH/s)",
    headline: "Substation-Backed Industrial Scale From the Ground Up.",
    paragraphs: [
      "True infrastructure credibility starts outside the server hall—at the substation, transformer yard, and industrial chiller banks that keep megawatts of compute online year-round. Our flagship campus is built on purpose-engineered industrial land with direct high-voltage grid interconnects, N+1 dry-cooler and adiabatic chiller arrays, and perimeter security designed for continuous heavy-load operation. Every megawatt entering the yard is metered, conditioned, and distributed through redundant switchgear to guarantee uninterrupted power delivery.",
      "The Enterprise Megawatt tier connects funds, mining syndicates, and high-volume operators directly to this foundational layer. Securing 5.0+ PH/s on a full 365-day contract locks in wholesale power rates, dedicated transformer capacity, and verifiable on-site or live-video facility audits. When you deploy at the megawatt level, you are backed by physical steel, industrial thermal rejection, and utility-grade power infrastructure.",
    ],
    telemetry: [
      { label: "Facility Power", value: "Direct High-Voltage Substation Interconnect (N+1 Switchgear)" },
      { label: "Heat Rejection", value: "Industrial Rooftop Dry-Cooler & Adiabatic Chiller Yard" },
      { label: "Verification", value: "Annual Contract Lock + Verifiable On-Site Audit Access" },
    ],
    ctaLabel: "Deploy Quantum Titan →",
  },
];

export default function InfrastructurePage() {
  const [activeSection, setActiveSection] = useState<string>("node-starter");
  const [selectedPlanForModal, setSelectedPlanForModal] = useState<MiningMode | null>(null);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);

  const setSpeedTier = useMiningStore((s) => s.setSpeedTier);

  // Track active section in viewport for sticky pill highlighting
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.05 }
    );

    INFRA_TIERS.forEach((tier) => {
      const el = document.getElementById(tier.id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const handleSelectTier = (tierIndex: number) => {
    const plan = MINING_PLANS[Math.min(tierIndex, MINING_PLANS.length - 1)] || MINING_PLANS[0];
    setSpeedTier(plan.tierIndex);
    trackActivity("infra_tier_click", `Clicked Deploy ${plan.name} on Infrastructure Page`, {
      tierIndex,
      plan: plan.name,
      priceUsd: plan.priceUsd,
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
    setSelectedPlanForModal(plan);
    setIsEmailModalOpen(true);
  };

  return (
    <main className="infra-page">
      {/* ─── STICKY SUB-NAVIGATION (ZERO LOST USERS ON MOBILE & DESKTOP) ─── */}
      <div className="infra-sticky-nav">
        <div className="container infra-sticky-inner">
          <Link href="/" className="infra-back-home">
            ← Home
          </Link>
          <div className="infra-jump-pills" role="navigation" aria-label="Infrastructure Tiers">
            {INFRA_TIERS.map((tier) => (
              <a
                key={tier.id}
                href={`#${tier.id}`}
                className={`infra-jump-pill ${activeSection === tier.id ? "active" : ""}`}
              >
                <span className="infra-pill-num">{tier.step}</span>
                <span className="infra-pill-label">
                  {tier.pairedTier.split("(")[0].trim()}
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>

      {/* ─── INFRASTRUCTURE HERO HEADER ─── */}
      <section className="infra-hero">
        <div className="container">
          <div className="infra-breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <span className="infra-crumb-current">Mining Infrastructure &amp; Plans</span>
          </div>

          <span className="section-tag">// Global Datacenter Architecture</span>
          <h1 className="infra-hero-title">
            Institutional Hardware Behind Every <span className="gradient">ChukoHash</span> Contract
          </h1>
          <p className="infra-hero-sub">
            From climate-controlled air corridors to closed-loop liquid blades and substation-backed immersion campuses—explore the exact physical tier powering your cloud mining allocation.
          </p>

          <div className="infra-live-strip">
            <div className="infra-live-item">
              <span className="infra-live-dot" />
              <span className="infra-live-label">Active Nodes</span>
              <strong className="infra-live-val">17,809</strong>
            </div>
            <div className="infra-live-item">
              <span className="infra-live-label">Hash Power</span>
              <strong className="infra-live-val" style={{ color: "#ffae19" }}>888 PH/s</strong>
            </div>
            <div className="infra-live-item">
              <span className="infra-live-label">Online</span>
              <strong className="infra-live-val" style={{ color: "#22c55e" }}>5,673</strong>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 5 INFRASTRUCTURE TIERS ─── */}
      <section className="infra-tiers-wrap">
        <div className="container">
          {INFRA_TIERS.map((tier, idx) => {
            const isReversed = idx % 2 === 1;
            return (
              <article
                key={tier.id}
                id={tier.id}
                className={`infra-tier-card ${isReversed ? "reversed" : ""}`}
              >
                <div className="infra-tier-media">
                  <div className="infra-tier-img-wrap">
                    <img
                      src={tier.image}
                      alt={tier.imageAlt}
                      className="infra-tier-img"
                    />
                    <div className="infra-tier-img-badge">
                      <span className="infra-tier-step">{tier.step}</span>
                      <span>{tier.imageLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="infra-tier-body">
                  <div className="infra-paired-pill">{tier.pairedTier}</div>
                  <h2 className="infra-tier-headline">{tier.headline}</h2>

                  <div className="infra-tier-copy">
                    {tier.paragraphs.map((p, pIdx) => (
                      <p key={pIdx}>{p}</p>
                    ))}
                  </div>

                  <div className="infra-telemetry-box">
                    <div className="infra-telemetry-title">Key Telemetry Highlights</div>
                    <div className="infra-telemetry-grid">
                      {tier.telemetry.map((t) => (
                        <div key={t.label} className="infra-telemetry-row">
                          <span className="infra-tel-label">{t.label}</span>
                          <span className="infra-tel-val">{t.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="infra-tier-actions">
                    <button
                      type="button"
                      className="infra-tier-cta"
                      onClick={() => handleSelectTier(tier.tierIndex)}
                    >
                      {tier.ctaLabel}
                    </button>
                    <Link href="/#plans" className="infra-tier-secondary">
                      Compare All Plans
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ─── BOTTOM NAVIGATION SAFETY NET ─── */}
      <section className="infra-bottom-nav">
        <div className="container">
          <div className="infra-bottom-card">
            <div>
              <h3>Ready to deploy your cloud mining contract?</h3>
              <p>Return to the plan selector or launch your live mining dashboard immediately.</p>
            </div>
            <div className="infra-bottom-btns">
              <Link href="/#plans" className="btn btn-primary">
                Choose a Plan →
              </Link>
              <Link href="/" className="btn btn-outline">
                ← Back to Home
              </Link>
            </div>
          </div>
        </div>
      </section>

      <PlanEmailModal
        plan={selectedPlanForModal}
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
      />
    </main>
  );
}

