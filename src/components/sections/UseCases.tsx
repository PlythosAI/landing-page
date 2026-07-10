import { Package, Scale, Users } from "lucide-react";
import SectionHeading from "@/components/ui/SectionHeading";
import UseCaseCard from "@/components/ui/UseCaseCard";
import FadeIn from "@/components/ui/FadeIn";

const useCases = [
  {
    icon: <Users size={20} />,
    title: "Digital resale marketplaces",
    description:
      "Skins, in-game items, accounts — every listing haggled, most of it after hours. It values against your comps and makes the offer around the clock.",
  },
  {
    icon: <Package size={20} />,
    title: "Dealers of high-value goods",
    description:
      "Watches, instruments, hi-fi, antiques, sneakers — pieces buyers negotiate one at a time. It works each inquiry inside your floor and routes the rare or unusual straight to you.",
  },
  {
    icon: <Scale size={20} />,
    title: "Brokers on the spread",
    description:
      "When you sit between a supplier and a client — freight, marketplaces, resale desks — it negotiates both sides against the margin and terms you define.",
  },
];

export default function UseCases() {
  return (
    <section className="py-24 px-6">
      <div className="max-w-content mx-auto">
        <FadeIn>
          <SectionHeading
            kicker="Who It's For"
            title="Wherever the Price Is Negotiated"
            subtitle="If someone on your side hammers out price message by message, PlythosAI can run it — on any side of the table."
          />
        </FadeIn>
        <div className="grid md:grid-cols-3 gap-3 md:gap-6">
          {useCases.map((useCase, i) => (
            <FadeIn key={useCase.title} delay={i * 100} className="h-full">
              <UseCaseCard {...useCase} />
            </FadeIn>
          ))}
        </div>
        <FadeIn delay={300}>
          <p className="text-center text-xs text-zinc-500 mt-8 max-w-xl mx-auto leading-relaxed">
            Start with the negotiation. When you&apos;re ready, we extend
            upstream — sourcing and valuation — to win more of the deal.
          </p>
        </FadeIn>
      </div>
    </section>
  );
}
