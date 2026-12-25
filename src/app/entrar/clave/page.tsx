"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AuthForm } from "@/components/auth-form";

function PinPage() {
  const params = useSearchParams();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  if (params.get("email")) return <AuthForm mode="pin-verify" />;
  return <AuthForm mode="pin-request" />;
}

export default function PinRoute() {
  return (
    <Suspense>
      <PinPage />
    </Suspense>
  );
}
