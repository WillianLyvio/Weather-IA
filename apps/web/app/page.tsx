"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "../providers/auth-provider";

export default function HomePage() {
  const router = useRouter();
  const { token, loading } = useAuth();

  useEffect(() => {
    if (loading) {
      return;
    }
    router.replace(token ? "/dashboard" : "/login");
  }, [loading, token, router]);

  return null;
}
