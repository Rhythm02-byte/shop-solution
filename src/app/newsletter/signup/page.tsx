import { SignupForm } from "@/features/marketing";

export const metadata = { title: "Newsletter signup" };

export default function SignupPage() {
  return (
    <main className="mx-auto max-w-xl p-5">
      <SignupForm />
    </main>
  );
}
