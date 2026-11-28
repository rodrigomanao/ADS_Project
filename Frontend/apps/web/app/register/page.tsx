import type { Metadata } from "next";
import RegisterForm from "./RegisterForm";

export const metadata: Metadata = {
  title: "Create an account — MetroIsJustABus",
};

/** Passenger registration (spec 005 US1; FR-001, FR-002). */
export default function RegisterPage() {
  return (
    <main>
      <h1>Create a passenger account</h1>
      <RegisterForm />
    </main>
  );
}
