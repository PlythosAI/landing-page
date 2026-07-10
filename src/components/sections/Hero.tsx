import CtaButton from "@/components/ui/CtaButton";

export default function Hero() {
  return (
    <section className="min-h-hero flex items-center px-4 sm:px-6 border-b border-zinc-800">
      <div className="max-w-content mx-auto">
        <h1 className="text-3xl md:text-5xl font-bold text-white leading-tight mb-4 max-w-175">
          AI That{" "}
          <span className="text-amber-400">
            Negotiates.
          </span>{" "}
          So you don&apos;t do it by hand.
        </h1>
        <p className="text-sm md:text-base text-zinc-400 max-w-2xl mb-8 leading-relaxed">
          On deals where price is worked out one counterparty at a time — you
          buying, you selling, or you in the middle on the spread — PlythosAI
          runs the back-and-forth 24/7, inside the limits you set, and escalates
          the unusual.
        </p>
        <div className="flex flex-wrap gap-3">
          <CtaButton type="early-access">Book a Demo</CtaButton>
        </div>
      </div>
    </section>
  );
}
