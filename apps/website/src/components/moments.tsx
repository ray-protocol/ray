import { useEffect } from "react";

const LOADER = "/kit/moments/moments.js";

export function Moments() {
  useEffect(() => {
    document.documentElement.classList.add("mo-js");
    const safe = setTimeout(() => document.documentElement.classList.add("mo-safe"), 2500);
    const script = Object.assign(document.createElement("script"), { type: "module", src: LOADER });
    document.body.append(script);
    return () => {
      clearTimeout(safe);
      script.remove();
    };
  }, []);
  return null;
}
