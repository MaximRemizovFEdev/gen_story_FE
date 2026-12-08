"use client";

import { useAuthMethods } from "./hooks";
import "./AuthMethods.css";

const providerNames = { yandex: "Яндекс", vk: "VK" };

export default function AuthMethods({ navigateToAuthorization = (url: string) => window.location.assign(url) }: {
  navigateToAuthorization?: (url: string) => void;
}) {
  const { methods, loading, pendingProvider, error, reload, link, unlink } = useAuthMethods(navigateToAuthorization);

  return (
    <section className="auth-methods" aria-labelledby="auth-methods-title">
      <div className="auth-methods__heading">
        <div>
          <h2 id="auth-methods-title">Способы входа</h2>
          <p>Привяжите второй способ, чтобы сохранить доступ к аккаунту.</p>
        </div>
        <button type="button" className="button button--secondary" onClick={() => void reload()} disabled={loading || !!pendingProvider}>
          Обновить
        </button>
      </div>
      {loading && <p role="status">Загружаем способы входа…</p>}
      {error && <p className="auth-inline-error" role="alert">{error}</p>}
      {!loading && methods && (
        <ul className="auth-methods__list">
          {methods.map((method) => (
            <li className="auth-methods__item" key={method.provider}>
              <div className="auth-methods__details">
                <h3>{providerNames[method.provider]}</h3>
                <p>{method.linked ? "Привязан" : "Не привязан"}</p>
                {!method.available && <p>Способ входа сейчас не настроен.</p>}
                {method.linked && method.unlinkBlockedReason === "LAST_AUTH_METHOD" && (
                  <p>Нельзя отвязать последний доступный способ входа.</p>
                )}
                {!method.linked && method.available && !method.canLink && (
                  <p>Привязка сейчас недоступна.</p>
                )}
              </div>
              {method.canLink && (
                <button type="button" className="button button--primary" onClick={() => void link(method.provider)} disabled={!!pendingProvider}>
                  {pendingProvider === method.provider ? "Переходим…" : "Привязать"}
                </button>
              )}
              {method.linked && (
                <button type="button" className="button button--secondary" onClick={() => void unlink(method.provider)} disabled={!method.canUnlink || !!pendingProvider}>
                  {pendingProvider === method.provider ? "Отвязываем…" : "Отвязать"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
