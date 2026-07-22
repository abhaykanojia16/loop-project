"use client";
import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ workspaceName: "", name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data.error?.formErrors?.[0] || data.error || "Signup failed.");
      setLoading(false);
      return;
    }
    const signInRes = await signIn("credentials", {
      redirect: false,
      email: form.email,
      password: form.password
    });
    setLoading(false);
    if (signInRes?.ok) router.push("/dashboard");
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-brand-900 px-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 w-full max-w-sm">
        <h1 className="text-2xl font-bold text-brand-900 mb-1">Create your workspace</h1>
        <p className="text-sm text-gray-500 mb-6">You'll be the workspace Admin.</p>
        <form onSubmit={handleSubmit} className="space-y-4">
          {[
            { key: "workspaceName", label: "Workspace / company name", type: "text" },
            { key: "name", label: "Your name", type: "text" },
            { key: "email", label: "Email", type: "email" },
            { key: "password", label: "Password", type: "password" }
          ].map((f) => (
            <div key={f.key}>
              <label className="text-sm font-medium">{f.label}</label>
              <input
                required
                type={f.type}
                value={(form as any)[f.key]}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                className="mt-1 w-full border rounded-lg px-3 py-2"
              />
            </div>
          ))}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            disabled={loading}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white rounded-lg py-2 font-medium disabled:opacity-50"
          >
            {loading ? "Creating..." : "Create workspace"}
          </button>
        </form>
        <p className="text-sm text-gray-500 mt-4">
          Already have an account?{" "}
          <Link href="/login" className="text-brand-500 font-medium">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
