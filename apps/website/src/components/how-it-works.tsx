import { RotateCcwIcon } from "lucide-react";
import { useState } from "react";
import { FlowDemo } from "#/components/demos/flow-demo";
import { Button } from "#/components/ui/button";

export function HowItWorks() {
  const [run, setRun] = useState(0);
  return (
    <section id="how-it-works" className="section" style={{ "--h": 0 }}>
      <div className="wrap flex h-full flex-col gap-8 sm:gap-12">
        <div className="section-head flex items-end justify-between gap-6">
          <h2 className="max-w-3xl text-[32px]/[1.1] tracking-[-0.03em] sm:text-5xl/[1.05]">
            Payments from every chain land in one Stellar wallet
          </h2>
          <Button
            variant="outline"
            size="icon-lg"
            className="group/replay hidden size-11 sm:inline-flex"
            aria-label="Play again"
            title="Play again"
            onClick={() => setRun((count) => count + 1)}
          >
            <RotateCcwIcon
              aria-hidden="true"
              className="size-[18px] transition-transform duration-300 ease-(--ease-out) group-active/replay:-rotate-90 motion-reduce:transition-none"
            />
          </Button>
        </div>
        <div className="min-h-0 flex-1" data-ui="">
          <FlowDemo key={run} />
        </div>
      </div>
    </section>
  );
}
