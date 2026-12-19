import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { SignInScreen } from "@/components/sign-in-screen";
import { saveSession, savedSession } from "@/lib/session";

type SignInSearch = { readonly redirect?: string };

const safeRedirect = (target: string | undefined): string =>
  target?.startsWith("/") === true && !target.startsWith("//") ? target : "/";

export const Route = createFileRoute("/sign-in")({
  ssr: false,
  validateSearch: (search: { readonly redirect?: unknown }): SignInSearch =>
    typeof search.redirect === "string" ? { redirect: search.redirect } : {},
  beforeLoad: ({ search }) => {
    if (savedSession() !== undefined) {
      redirect({ href: safeRedirect(search.redirect), throw: true });
    }
  },
  component: SignInPage,
});

function SignInPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  return (
    <SignInScreen
      onSignedIn={(session) => {
        saveSession(session);
        void navigate({ href: safeRedirect(search.redirect), replace: true });
      }}
    />
  );
}
