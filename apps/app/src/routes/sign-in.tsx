import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { SignInScreen } from "@/components/sign-in-screen";
import { getChallenge, getSignedInOwner, signIn } from "@/server/sign-in";

type SignInSearch = { readonly redirect?: string };

const safeRedirect = (target: string | undefined): string =>
  target?.startsWith("/") === true && !target.startsWith("//") ? target : "/";

export const Route = createFileRoute("/sign-in")({
  validateSearch: (search: { readonly redirect?: unknown }): SignInSearch =>
    typeof search.redirect === "string" ? { redirect: search.redirect } : {},
  beforeLoad: async ({ search }) => {
    if ((await getSignedInOwner()) !== null) {
      redirect({ href: safeRedirect(search.redirect), throw: true });
    }
  },
  component: SignInPage,
});

function SignInPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const challenge = useServerFn(getChallenge);
  const exchange = useServerFn(signIn);
  return (
    <SignInScreen
      server={{
        challenge: (account) => challenge({ data: { account } }),
        signIn: (transaction) => exchange({ data: { transaction } }),
      }}
      onSignedIn={() => void navigate({ href: safeRedirect(search.redirect), replace: true })}
    />
  );
}
