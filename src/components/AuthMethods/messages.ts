import type { AuthMethodLinkResult } from "../../types/ApiService";
import type { ApiError } from "../../services/ApiService";

const apiMessages: Record<string, string> = {
  AUTHENTICATION_REQUIRED: "Сессия истекла. Войдите снова.",
  CSRF_FAILED: "Запрос отклонён. Обновите страницу и попробуйте снова.",
  UNKNOWN_PROVIDER: "Неизвестный способ входа.",
  METHOD_NOT_LINKED: "Этот способ уже отвязан. Обновите список.",
  LAST_AUTH_METHOD: "Нельзя отвязать последний доступный способ входа.",
  PROVIDER_UNAVAILABLE: "Этот способ входа сейчас не настроен.",
  METHODS_NOT_CONFIGURED: "Привязка способов входа пока недоступна.",
  AUTH_TEMPORARILY_UNAVAILABLE: "Сервис входа временно недоступен. Попробуйте позже.",
};

export function authMethodErrorMessage(error: unknown): string {
  const code = (error as ApiError | null)?.code;
  return code && apiMessages[code]
    ? apiMessages[code]
    : "Не удалось выполнить действие. Попробуйте ещё раз.";
}

export const linkResultMessages: Record<AuthMethodLinkResult, string> = {
  linked: "Получен результат привязки. Актуальный статус показан ниже.",
  already_linked: "Этот способ входа уже был привязан. Проверяем состояние.",
  IDENTITY_IN_USE: "Этот профиль уже принадлежит другому аккаунту. Автоматического объединения нет.",
  PROVIDER_ALREADY_LINKED: "К аккаунту уже привязан другой профиль этого сервиса.",
  SESSION_CHANGED: "Сессия изменилась. Войдите снова и начните привязку заново.",
  AUTH_CANCELLED: "Привязка была отменена.",
  INVALID_OAUTH_ATTEMPT: "Попытка привязки устарела. Начните её заново.",
  PROVIDER_AUTH_FAILED: "Не удалось подтвердить вход у провайдера. Попробуйте ещё раз.",
  AUTH_TEMPORARILY_UNAVAILABLE: "Сервис входа временно недоступен. Попробуйте позже.",
};

export function parseLinkResult(search: string): { provider: "yandex" | "vk"; result: AuthMethodLinkResult } | null {
  const params = new URLSearchParams(search);
  const provider = params.get("provider");
  const result = params.get("result");
  if (params.get("operation") !== "link" ||
      (provider !== "yandex" && provider !== "vk") ||
      !result || !Object.hasOwn(linkResultMessages, result)) return null;
  return { provider, result: result as AuthMethodLinkResult };
}
