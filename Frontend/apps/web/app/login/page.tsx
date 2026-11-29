import type { Metadata } from "next";
import PageIntro from "../ui/PageIntro";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "Sign in — MetroIsJustABus",
};

type LoginPageProps = { searchParams: Promise<{ registered?: string; expired?: string }> };

/** Sign-in for passengers and staff (spec 005 US2; FR-003, FR-011). */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { registered, expired } = await searchParams;
  return (
    <div className="auth">
      <PageIntro title="Sign in">Passengers and staff use the same sign-in. You go straight to your own area.</PageIntro>
      <section className="glass glass--card auth__card enter" style={{ ["--i" as string]: 2 }} aria-label="Sign-in form">
        {expired === "1" && (
          <p role="status" className="notice notice--info">
            Your session has expired. Please sign in again.
          </p>
        )}
        {registered === "1" && (
          <p role="status" className="notice notice--success">
            Your account was created. You can sign in now.
          </p>
        )}
        <LoginForm />
      </section>
    </div>
  );
}
