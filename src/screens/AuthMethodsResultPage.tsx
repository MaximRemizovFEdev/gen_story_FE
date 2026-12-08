"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import AuthMethods from "../components/AuthMethods/AuthMethods";
import { linkResultMessages, parseLinkResult } from "../components/AuthMethods/messages";
import type { AuthMethodLinkResult, AuthMethodProvider } from "../types/ApiService";

type CallbackResult = { provider: AuthMethodProvider; result: AuthMethodLinkResult };

export default function AuthMethodsResultPage() {
  const [callback, setCallback] = useState<CallbackResult | null | undefined>(undefined);

  useEffect(() => {
    setCallback(parseLinkResult(window.location.search));
  }, []);

  if (callback === undefined) {
    return <main className="auth-page"><p className="auth-status">Проверяем результат…</p></main>;
  }

  return (
    <main className="auth-page">
      <div className="settings-page">
        <header className="settings-page__heading">
          <span className="auth-card__kicker">Настройки</span>
          <h1>Результат привязки</h1>
        </header>
        <p role="status">
          {callback ? linkResultMessages[callback.result] : "Не удалось прочитать результат привязки. Проверьте способы входа в настройках."}
        </p>
        {callback?.result === "SESSION_CHANGED" && <Link href="/auth" className="button button--primary">Войти снова</Link>}
        {callback && <AuthMethods />}
        <Link href="/app/settings" className="settings-page__back">Вернуться в настройки</Link>
      </div>
    </main>
  );
}
