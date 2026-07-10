import CtaButton from "@/components/ui/CtaButton";
import FadeIn from "@/components/ui/FadeIn";

export default function CallToAction() {
  return (
    <section className="py-6 px-3">
      <div className="w-fit mx-auto">
        <FadeIn>
          <div className="border border-brand-500/40 bg-black px-6 py-12 md:px-12 md:py-16 text-center">
            <div className="mb-3">
              <span className="text-brand-500 text-[10px] tracking-[0.25em] uppercase">
                ── Start a Pilot ──
              </span>
            </div>
            <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">
              Run It on Your Next Deal
            </h2>
            <p className="text-zinc-400 text-sm mb-8 max-w-lg mx-auto leading-relaxed">
              Performance-only pilot — no setup, no monthly. You set the limits,
              we run the negotiations, and we&apos;re paid on the money won above
              your baseline. Scoped in under a week.
            </p>
            <CtaButton type="quote" className="mx-auto">Start a Pilot</CtaButton>
          </div>
        </FadeIn>
      </div>
    </section>
  );
}
