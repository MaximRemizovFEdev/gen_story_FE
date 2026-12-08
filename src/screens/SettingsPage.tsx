"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AUTH_STATUS, useAuth } from "../auth/AuthContext";
import AuthMethods from "../components/AuthMethods/AuthMethods";

export default function SettingsPage() {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === AUTH_STATUS.ANONYMOUS) router.replace("/auth");
  }, [router, status]);

  if (status !== AUTH_STATUS.AUTHENTICATED) {
    return <main className="auth-page"><p className="auth-status">Проверяем сессию…</p></main>;
  }

  return (
    <main className="auth-page">
      <div className="settings-page">
        <Link href="/app" className="settings-page__back">← В личный кабинет</Link>
        <header className="settings-page__heading">
          <h1>Настройки</h1>
        </header>
        <AuthMethods />
      </div>
    </main>
  );
}
