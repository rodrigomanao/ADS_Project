import type { Metadata } from "next";
import LoginForm from "./LoginForm";

export const metadata: Metadata = {
  title: "Sign in — MetroIsJustABus",
};

type LoginPageProps = { searchParams: Promise<{ registered?: string; expired?: string }> };

/** Sign-in for passengers and staff (spec 005 US2; FR-003, FR-011). */
export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { registered, expired } = await searchParams;
  return (
    <main>
      <h1>Sign in</h1>
      {expired === "1" && <p role="status">Your session has expired. Please sign in again.</p>}
      {registered === "1" && <p role="status">Your account was created. You can sign in now.</p>}
      <LoginForm />
    </main>
  );
}
