"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../auth/AuthContext";
import { finishAuthAnalytics } from "../utils/analytics";

type TAuth = {
  refreshSession: any;
};

export default function AuthSuccessPage() {
  const { refreshSession } = useAuth() as TAuth;
  const router = useRouter();

  useEffect(() => {
    let active = true;
    refreshSession()
      .then((user) => {
        if (!active) return;
        if (user) finishAuthAnalytics();
        router.replace(user ? "/app" : "/auth");
      })
      .catch(() => {
        if (active) router.replace("/auth/error");
      });
    return () => {
      active = false;
    };
  }, [refreshSession, router]);

  return (
    <main className="auth-page">
      <p className="auth-status">Проверяем сессию…</p>
    </main>
  );
}
