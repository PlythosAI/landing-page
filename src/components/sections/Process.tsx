import {
  Gauge,
  SlidersHorizontal,
  MessagesSquare,
  Handshake,
  TrendingUp,
} from "lucide-react";
import SectionHeading from "@/components/ui/SectionHeading";
import FadeIn from "@/components/ui/FadeIn";

const steps = [
  {
    title: "Baseline",
    description:
      "We measure how your deals close today — win rates, realized prices — so there's a clean number to beat and to hold us to.",
    icon: <Gauge size={24} />,
  },
  {
    title: "Your Floor, Your Comps",
    description:
      "You set the floor on every item and the comps it values against. It never goes below your floor, and valuations are yours to review before anything ships.",
    icon: <SlidersHorizontal size={24} />,
  },
  {
    title: "Plug Into Your Chat",
    description:
      "It runs inside the chat you already use — Tidio or any existing tool — or we stand one up for you. Nothing changes about how buyers reach you.",
    icon: <MessagesSquare size={24} />,
  },
  {
    title: "Negotiate & Escalate",
    description:
      "It works offers 24/7 within your limits, and routes anything high-value, unusual, or out-of-policy straight to your team.",
    icon: <Handshake size={24} />,
  },
  {
    title: "Proven Uplift",
    description:
      "We report the money won above your baseline, measured cleanly — the number you're billed on and the proof you can stand behind.",
    icon: <TrendingUp size={24} />,
  },
];

export default function Process() {
  return (
    <section className="py-24 px-6">
      <div className="max-w-content mx-auto">
        <FadeIn>
          <SectionHeading
            kicker="The Process"
            title="How a Pilot Works"
            subtitle="A pilot built to remove your risk: we plug in where you already work, stay inside your limits, and prove the lift against your own numbers."
          />
        </FadeIn>

        <div className="max-w-3xl mx-auto">
          {steps.map((step, i) => {
            const isEven = i % 2 === 0;
            const isFirst = i === 0;
            const isLast = i === steps.length - 1;
            const number = String(i + 1).padStart(2, "0");
            return (
              <FadeIn key={step.title} delay={i * 80}>
                <div className="relative grid grid-cols-[2rem_1fr] md:grid-cols-2 gap-x-4 md:gap-x-16 gap-y-4 md:gap-y-0 items-center py-6 md:py-14">
                  {/* Mobile: dot column */}
                  <div className="md:hidden row-span-2 flex items-center justify-center">
                    <div className="relative z-10 w-2.5 h-2.5 rounded-full bg-amber-500 ring-4 ring-amber-500/10" />
                  </div>

                  {/* Mobile: full segment from dot to next dot */}
                  {!isLast && (
                    <div className="md:hidden absolute left-4 -translate-x-1/2 top-1/2 h-full w-px bg-amber-500/20" />
                  )}

                  {/* Desktop: full segment from dot to next dot */}
                  {!isLast && (
                    <div className="hidden md:block absolute left-1/2 top-1/2 h-full w-px bg-amber-500/20 -translate-x-1/2" />
                  )}

                  {/* Desktop: dot on center */}
                  <div className="hidden md:block absolute left-1/2 top-1/2 w-3 h-3 rounded-full bg-amber-500 ring-4 ring-amber-500/10 -translate-x-1/2 -translate-y-1/2 z-10" />

                  {/* Icon */}
                  <div
                    className={
                      isEven
                        ? "md:order-2 md:flex md:justify-start md:pl-8"
                        : "md:order-1 md:flex md:justify-end md:pr-8"
                    }
                  >
                    <div className="relative w-fit">
                      <div className="absolute -top-2 -left-2 z-10 w-6 h-6 border border-amber-500/40 bg-black flex items-center justify-center text-[10px] font-bold text-amber-500 tracking-wider">
                        {number}
                      </div>
                      <div className="w-20 h-20 md:w-24 md:h-24 border border-amber-500/40 bg-black flex items-center justify-center text-amber-500/60">
                        {step.icon}
                      </div>
                    </div>
                  </div>

                  {/* Text */}
                  <div
                    className={
                      isEven ? "md:order-1 md:pr-8" : "md:order-2 md:pl-8"
                    }
                  >
                    <h3 className="text-sm font-bold text-amber-400 uppercase tracking-wider mb-3">
                      {step.title}
                    </h3>
                    <p className="text-zinc-400 text-sm leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </div>
              </FadeIn>
            );
          })}
        </div>
      </div>
    </section>
  );
}
