"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import ContactButton from "@/components/ContactButton";
import { FIELD_SETTINGS, FieldController } from "@/lib/field/engine";

type Reveal = ReadonlyArray<"in" | "wait">;

export default function Landing({ year }: { year: number }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLCanvasElement>(null);
  const headRef = useRef<HTMLHeadingElement>(null);
  // Each of the five rows below the hero (the footer counts as one): 'wait' until it scrolls into view.
  const [reveal, setReveal] = useState<Reveal | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const controller = new FieldController({
      root,
      field: fieldRef.current,
      head: headRef.current,
      onReveal: (state: Reveal) => setReveal(state.slice()),
    });
    controller.mount();
    return () => controller.unmount();
  }, []);

  const rv = (i: number) => (reveal?.[i] === "wait" ? "wait" : "in");

  return (
    <div
      id="top"
      ref={rootRef}
      data-theme={FIELD_SETTINGS.theme === "Dark" ? "Dark" : "Light"}
    >
      <header className="hero">
        <canvas ref={fieldRef} className="field" data-role="field" aria-hidden="true" />
        <div className="hero-inner">
          <nav aria-label="Primary" className="nav">
            <a href="#top" className="brand">
              <Image
                className="mark"
                src="/mark.png"
                alt=""
                width={26}
                height={26}
                loading="eager"
                unoptimized
              />
              PlythosAI
            </a>
            <div className="nav-links">
              <a className="q" href="#research">
                Research
              </a>
              <a className="q" href="#contact">
                Contact
              </a>
            </div>
          </nav>
          <div className="hero-foot">
            <h1 ref={headRef} className="headline" data-role="headline">
              We build AI agents that negotiate better&nbsp;deals, and the tools to measure their
              edge.
            </h1>
          </div>
        </div>
      </header>

      <main className="content">
        <section data-rv={rv(0)} aria-labelledby="l-agents" className="row">
          <h2 id="l-agents" className="label">
            Agents
          </h2>
          <div className="row-main row-split">
            <div className="copy">
              <p className="lede">The negotiation layer for agentic commerce.</p>
              <p className="body">
                We build latent world models of negotiation and the environments our agents train
                in. They plan before they speak, whether the other side is a person or another
                agent.
              </p>
            </div>
            {FIELD_SETTINGS.rowFigures && (
              <div className="figure">
                <canvas data-role="figure" data-scene="World model" aria-hidden="true" />
              </div>
            )}
          </div>
        </section>

        <section data-rv={rv(1)} aria-labelledby="l-measure" className="row">
          <h2 id="l-measure" className="label">
            Measurement
          </h2>
          <div className="row-main row-split">
            <div className="copy">
              <p className="lede">
                Robust, diverse agents, tested&nbsp;to&nbsp;destruction before they speak for
                a&nbsp;principal.
              </p>
              <p className="body">
                We tie scores to real outcomes and measure what an adversary that learns can take
                from an agent. We publish our methods.
              </p>
            </div>
            {FIELD_SETTINGS.rowFigures && (
              <div className="figure">
                <canvas data-role="figure" data-scene="Adversary" aria-hidden="true" />
              </div>
            )}
          </div>
        </section>

        <section data-rv={rv(2)} id="research" aria-labelledby="l-research" className="row">
          <h2 id="l-research" className="label label-tight">
            Research
          </h2>
          <div className="row-main row-stack">
            <a href="https://neurips.cc/virtual/2026/175370" className="paper">
              Measuring How AI Agents Persuade and Negotiate: Outcome-Grounded Process Evaluation
              of Strategic Dialogue
              <svg aria-hidden="true" width="11" height="11" viewBox="0 0 11 11">
                <path d="M2 9 L9 2 M3.5 2 H9 V7.5" />
              </svg>
            </a>
            <p className="venue">NeurIPS 2026 Workshop · AI and the Self</p>
          </div>
        </section>

        <section data-rv={rv(3)} id="contact" aria-labelledby="l-contact" className="row">
          <h2 id="l-contact" className="label">
            Contact
          </h2>
          <div className="row-main">
            <ContactButton />
          </div>
        </section>

        <footer data-rv={rv(4)} className="foot">
          <span>© {year} PlythosAI. All rights reserved.</span>
        </footer>
      </main>
    </div>
  );
}
