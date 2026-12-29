"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

function ResetInner() {
  const params = useSearchParams();
  return <AuthForm mode="reset" token={params.get("token") ?? ""} />;
}

export default function ResetPage() {
  return (
    <Suspense>
      <ResetInner />
    </Suspense>
  );
}
