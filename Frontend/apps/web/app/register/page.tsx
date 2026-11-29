import type { Metadata } from "next";
import PageIntro from "../ui/PageIntro";
import RegisterForm from "./RegisterForm";

export const metadata: Metadata = {
  title: "Create an account — MetroIsJustABus",
};

/** Passenger registration (spec 005 US1; FR-001, FR-002). */
export default function RegisterPage() {
  return (
    <div className="auth">
      <PageIntro title="Create a passenger account">
        It takes less than a minute.
      </PageIntro>
      <section className="glass glass--card auth__card enter" style={{ ["--i" as string]: 2 }} aria-label="Registration form">
        <RegisterForm />
      </section>
    </div>
  );
}
