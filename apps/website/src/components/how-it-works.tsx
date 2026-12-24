import { useState } from "react";
import { FlowDemo } from "#/components/demos/flow-demo";
import { Button } from "#/components/ui/button";

export function HowItWorks() {
  const [run, setRun] = useState(0);
  return (
    <section id="how-it-works" className="section" style={{ "--h": 1 }}>
      <div className="wrap flex h-full flex-col gap-8 sm:gap-12">
        <div className="section-head flex flex-wrap items-end justify-between gap-6">
          <h2 className="max-w-3xl text-[32px]/[1.1] tracking-[-0.03em] sm:text-5xl/[1.05]">
            Payments from every chain land in one Stellar wallet
          </h2>
          <Button
            variant="outline"
            size="lg"
            className="hidden h-11 px-4 text-sm sm:inline-flex"
            onClick={() => setRun((count) => count + 1)}
          >
            Play again
          </Button>
        </div>
        <div className="min-h-0 flex-1" data-ui="">
          <FlowDemo key={run} />
        </div>
      </div>
    </section>
  );
}
