import { ChainIcon, Logo, StellarIcon } from "#/components/brand";
import { CHAINS, LEGS, usd } from "#/lib/content";
import type { Act } from "#/stageshow/act";
import type { Rect } from "#/stageshow/measure";
import { Connector } from "#/stageshow/motion/Connector";
import { Count } from "#/stageshow/motion/Count";
import { Stage } from "#/stageshow/stage";
import "./ray-look.css";
import "./flow-demo.css";

type Scene = { readonly step: 0 | 1 | 2 | 3; readonly paid: number };

const DONE: Scene = { step: 3, paid: LEGS.length };

const TOTAL = LEGS.reduce((sum, leg) => sum + leg.amount, 0);

const WALLET_BEFORE = 1266.32;

const STEPS = ["Agents pay on any chain", "Ray moves the money", "You get paid on Stellar"];

async function script(act: Act<Scene>) {
  await act.wait(600);
  act.put({ step: 1 });
  for (const index of LEGS.map((_, i) => i)) {
    await act.wait(380);
    act.put({ paid: index + 1 });
  }
  await act.wait(900);
  act.put({ step: 2 });
  await act.wait(1100);
  act.put({ step: 3 });
  await act.wait(1600);
}

const right = (rect: Readonly<Rect>) => ({ x: rect.x + rect.width, y: rect.y + rect.height / 2 });
const left = (rect: Readonly<Rect>) => ({ x: rect.x, y: rect.y + rect.height / 2 });
const bottom = (rect: Readonly<Rect>) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height });
const top = (rect: Readonly<Rect>) => ({ x: rect.x + rect.width / 2, y: rect.y });

export function FlowDemo() {
  return (
    <Stage<Scene>
      width={1280}
      height={470}
      compact={{ below: 760, width: 358, height: 560 }}
      theme="dark"
      fidelity="realistic"
      initial={{ step: 0, paid: 0 }}
      poster={DONE}
      play="once"
      speed={1.5}
      script={script}
      className="ray-look rf"
    >
      {(scene, rect, layout) => {
        const compact = layout === "compact";
        const ray = rect("ray");
        const wallet = rect("wallet");
        return (
          <>
            <ol className="rf-steps">
              {STEPS.map((label, index) => (
                <li key={label} className="rf-step" data-on={scene.step >= index + 1 || undefined}>
                  <span className="rf-num">{index + 1}</span>
                  {label}
                </li>
              ))}
            </ol>
            <ul className="rf-chains" data-target="chains">
              {LEGS.map((leg, index) => (
                <li
                  key={leg.chain}
                  className="rf-chain"
                  data-target={`chain-${leg.chain}`}
                  data-paid={scene.paid > index || undefined}
                >
                  <ChainIcon chain={leg.chain} eager className="size-7 rounded-lg" />
                  <span className="rf-chain-name">{CHAINS[leg.chain].name}</span>
                  <span className="rf-leg">
                    +{leg.amount.toFixed(2)} {leg.token}
                  </span>
                </li>
              ))}
            </ul>
            <div
              className="rf-ray"
              data-target="ray"
              data-on={scene.step >= 2 || undefined}
              data-active={scene.paid > 0 || undefined}
            >
              <Logo className="h-9 w-7" />
              <span className="rf-ray-name">Ray</span>
            </div>
            <div className="rf-wallet" data-target="wallet" data-on={scene.step >= 3 || undefined}>
              <span className="rf-wallet-head">
                <span className="rf-stellar">
                  <StellarIcon className="size-4" />
                </span>
                Your Stellar wallet
              </span>
              <span className="rf-wallet-total">
                <Count
                  value={scene.step >= 3 ? WALLET_BEFORE + TOTAL : WALLET_BEFORE}
                  format={usd}
                  duration={600}
                />
                <span className="rf-wallet-unit">USDC</span>
              </span>
            </div>
            {compact && ray.width > 0 ? (
              <Connector
                show={scene.paid > 0}
                from={bottom(rect("chains"))}
                to={top(ray)}
                route="straight"
                dots="none"
                className="rf-line"
              />
            ) : null}
            {!compact && ray.width > 0
              ? LEGS.map((leg, index) => {
                  const chain = rect(`chain-${leg.chain}`);
                  return chain.width > 0 ? (
                    <Connector
                      key={leg.chain}
                      show={scene.paid > index}
                      from={right(chain)}
                      to={left(ray)}
                      route="curve"
                      dots="none"
                      className="rf-line"
                    />
                  ) : null;
                })
              : null}
            {ray.width > 0 && wallet.width > 0 ? (
              <Connector
                show={scene.step >= 3}
                from={compact ? bottom(ray) : right(ray)}
                to={compact ? top(wallet) : left(wallet)}
                route="straight"
                arrow
                className="rf-line rf-line--out"
              />
            ) : null}
          </>
        );
      }}
    </Stage>
  );
}
