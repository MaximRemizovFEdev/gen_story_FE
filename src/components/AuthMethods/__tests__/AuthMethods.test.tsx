import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import apiService from "../../../services/ApiService";
import { useAuth } from "../../../auth/AuthContext";
import AuthMethods from "../AuthMethods";
import SettingsPage from "../../../screens/SettingsPage";
import AuthMethodsResultPage from "../../../screens/AuthMethodsResultPage";
import type { AuthMethod } from "../../../types/ApiService";

vi.mock("../../../services/ApiService", () => ({ default: {
  getAuthMethods: vi.fn(), linkAuthMethod: vi.fn(), unlinkAuthMethod: vi.fn(),
} }));
vi.mock("../../../auth/AuthContext", () => ({
  AUTH_STATUS: { CHECKING: "checking", AUTHENTICATED: "authenticated", ANONYMOUS: "anonymous" },
  useAuth: vi.fn(),
}));

const yandex = (overrides: Partial<AuthMethod> = {}): AuthMethod => ({
  provider: "yandex", linked: true, available: true, canLink: false,
  canUnlink: false, unlinkBlockedReason: "LAST_AUTH_METHOD", ...overrides,
});
const vk = (overrides: Partial<AuthMethod> = {}): AuthMethod => ({
  provider: "vk", linked: false, available: true, canLink: true,
  canUnlink: false, unlinkBlockedReason: "NOT_LINKED", ...overrides,
});

const mockApi = apiService as unknown as {
  getAuthMethods: ReturnType<typeof vi.fn>;
  linkAuthMethod: ReturnType<typeof vi.fn>;
  unlinkAuthMethod: ReturnType<typeof vi.fn>;
};
const mockUseAuth = useAuth as unknown as ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({ status: "authenticated", invalidateSession: vi.fn() });
  mockApi.getAuthMethods.mockResolvedValue({ methods: [yandex(), vk()] });
  history.replaceState(null, "", "/");
});

describe("authentication methods", () => {
  it("protects settings and shows the server order only after authentication", async () => {
    const replace = vi.fn();
    globalThis.__NEXT_ROUTER_MOCK__ = { replace };
    mockUseAuth.mockReturnValue({ status: "anonymous", invalidateSession: vi.fn() });
    const { rerender } = render(<SettingsPage />);
    expect(screen.queryByRole("heading", { name: "Способы входа" })).not.toBeInTheDocument();
    expect(mockApi.getAuthMethods).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith("/auth");

    mockUseAuth.mockReturnValue({ status: "authenticated", invalidateSession: vi.fn() });
    rerender(<SettingsPage />);
    expect(await screen.findByRole("heading", { name: "Настройки" })).toBeInTheDocument();
    await screen.findByRole("heading", { name: "VK" });
    expect(screen.getByRole("link", { name: /личный кабинет/i })).toHaveAttribute("href", "/app");
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["Яндекс", "VK"]);
  });

  it("uses availability and canUnlink instead of offering forbidden actions", async () => {
    mockApi.getAuthMethods.mockResolvedValue({ methods: [yandex(), vk({ available: false, canLink: false })] });
    render(<AuthMethods />);
    const vkRow = (await screen.findByRole("heading", { name: "VK" })).closest("li")!;
    expect(within(vkRow).getByText(/не настроен/i)).toBeInTheDocument();
    expect(within(vkRow).queryByRole("button", { name: "Привязать" })).not.toBeInTheDocument();
    const yandexRow = screen.getByRole("heading", { name: "Яндекс" }).closest("li")!;
    expect(within(yandexRow).getByRole("button", { name: "Отвязать" })).toBeDisabled();
    expect(within(yandexRow).getByText(/последний доступный/i)).toBeInTheDocument();
  });

  it.each([
    ["vk", [yandex(), vk()]],
    ["yandex", [yandex({ linked: false, canLink: true, unlinkBlockedReason: "NOT_LINKED" }), vk({ linked: true, canLink: false, canUnlink: false, unlinkBlockedReason: "LAST_AUTH_METHOD" })]],
  ] as const)("starts linking %s via POST authorization URL", async (provider, methods) => {
    const navigate = vi.fn();
    mockApi.getAuthMethods.mockResolvedValue({ methods });
    mockApi.linkAuthMethod.mockResolvedValue({ authorizationUrl: "https://provider.example/authorize?state=abc" });
    render(<AuthMethods navigateToAuthorization={navigate} />);
    const row = (await screen.findByRole("heading", { name: provider === "vk" ? "VK" : "Яндекс" })).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Привязать" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith("https://provider.example/authorize?state=abc"));
    expect(mockApi.linkAuthMethod).toHaveBeenCalledWith(provider);
    expect(mockApi.unlinkAuthMethod).not.toHaveBeenCalled();
  });

  it.each(["vk", "yandex"] as const)("refreshes GET after %s callback and trusts GET status", async (provider) => {
    history.replaceState(null, "", `/auth/methods/result?operation=link&provider=${provider}&result=linked`);
    const methods = provider === "vk" ? [yandex(), vk()] : [yandex({ linked: false }), vk({ linked: true })];
    mockApi.getAuthMethods.mockResolvedValue({ methods });
    render(<AuthMethodsResultPage />);
    expect(await screen.findByText(/актуальный статус показан ниже/i)).toBeInTheDocument();
    await screen.findByRole("heading", { name: "VK" });
    expect(mockApi.getAuthMethods).toHaveBeenCalledTimes(1);
    const row = screen.getByRole("heading", { name: provider === "vk" ? "VK" : "Яндекс" }).closest("li")!;
    expect(within(row).getByText("Не привязан")).toBeInTheDocument();
  });

  it.each(["vk", "yandex"] as const)("shows %s linked when the callback GET confirms it", async (provider) => {
    history.replaceState(null, "", `/auth/methods/result?operation=link&provider=${provider}&result=linked`);
    mockApi.getAuthMethods.mockResolvedValue({ methods: [
      yandex({ linked: true, canLink: false }),
      vk({ linked: true, canLink: false, canUnlink: true, unlinkBlockedReason: null }),
    ] });
    render(<AuthMethodsResultPage />);
    const row = (await screen.findByRole("heading", { name: provider === "vk" ? "VK" : "Яндекс" })).closest("li")!;
    expect(within(row).getByText("Привязан")).toBeInTheDocument();
    expect(mockApi.getAuthMethods).toHaveBeenCalledTimes(1);
  });

  it("refreshes GET after unlink without signing out", async () => {
    mockApi.getAuthMethods
      .mockResolvedValueOnce({ methods: [yandex({ canUnlink: true, unlinkBlockedReason: null }), vk({ linked: true, canLink: false, canUnlink: true, unlinkBlockedReason: null })] })
      .mockResolvedValueOnce({ methods: [yandex(), vk()] });
    mockApi.unlinkAuthMethod.mockResolvedValue({ unlinked: true, signedOut: false });
    render(<AuthMethods />);
    const row = (await screen.findByRole("heading", { name: "VK" })).closest("li")!;
    await waitFor(() => expect(within(row).getByRole("button", { name: "Отвязать" })).toBeEnabled());
    fireEvent.click(within(row).getByRole("button", { name: "Отвязать" }));
    await waitFor(() => expect(mockApi.getAuthMethods).toHaveBeenCalledTimes(2));
    expect(mockApi.unlinkAuthMethod).toHaveBeenCalledWith("vk");
    expect(await screen.findByText("Не привязан")).toBeInTheDocument();
  });

  it("invalidates the local session when unlink signs out", async () => {
    const invalidateSession = vi.fn();
    const replace = vi.fn();
    mockUseAuth.mockReturnValue({ status: "authenticated", invalidateSession });
    globalThis.__NEXT_ROUTER_MOCK__ = { replace };
    mockApi.getAuthMethods.mockResolvedValue({ methods: [yandex({ canUnlink: true, unlinkBlockedReason: null }), vk({ linked: true, canLink: false, canUnlink: true, unlinkBlockedReason: null })] });
    mockApi.unlinkAuthMethod.mockResolvedValue({ unlinked: true, signedOut: true });
    render(<AuthMethods />);
    const row = (await screen.findByRole("heading", { name: "VK" })).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Отвязать" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/auth"));
    expect(invalidateSession).toHaveBeenCalledOnce();
    expect(mockApi.getAuthMethods).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["IDENTITY_IN_USE", /другому аккаунту/i],
    ["PROVIDER_ALREADY_LINKED", /уже привязан/i],
    ["SESSION_CHANGED", /войдите снова/i],
    ["AUTH_CANCELLED", /отменена/i],
    ["INVALID_OAUTH_ATTEMPT", /устарела/i],
    ["PROVIDER_AUTH_FAILED", /не удалось подтвердить/i],
    ["AUTH_TEMPORARILY_UNAVAILABLE", /временно недоступен/i],
    ["already_linked", /уже был привязан/i],
  ])("shows safe callback result %s and refreshes GET", async (result, message) => {
    history.replaceState(null, "", `/auth/methods/result?operation=link&provider=vk&result=${result}`);
    render(<AuthMethodsResultPage />);
    expect(await screen.findByText(message)).toBeInTheDocument();
    await waitFor(() => expect(mockApi.getAuthMethods).toHaveBeenCalledTimes(1));
    if (result === "SESSION_CHANGED") expect(screen.getByRole("link", { name: "Войти снова" })).toHaveAttribute("href", "/auth");
  });

  it("rejects unknown callback parameters without claiming success", async () => {
    history.replaceState(null, "", "/auth/methods/result?operation=login&provider=vk&result=linked");
    render(<AuthMethodsResultPage />);
    expect(await screen.findByText(/не удалось прочитать результат/i)).toBeInTheDocument();
    expect(mockApi.getAuthMethods).not.toHaveBeenCalled();
  });

  it.each([
    ["CSRF_FAILED", /запрос отклонён/i],
    ["UNKNOWN_PROVIDER", /неизвестный/i],
    ["METHOD_NOT_LINKED", /уже отвязан/i],
    ["LAST_AUTH_METHOD", /последний доступный/i],
    ["PROVIDER_UNAVAILABLE", /не настроен/i],
    ["METHODS_NOT_CONFIGURED", /привязка.*недоступна/i],
    ["AUTH_TEMPORARILY_UNAVAILABLE", /временно недоступен/i],
  ])("shows API error code %s without success state", async (code, message) => {
    mockApi.linkAuthMethod.mockRejectedValue(Object.assign(new Error("raw diagnostic"), { code }));
    render(<AuthMethods navigateToAuthorization={vi.fn()} />);
    const row = (await screen.findByRole("heading", { name: "VK" })).closest("li")!;
    fireEvent.click(within(row).getByRole("button", { name: "Привязать" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("alert")).not.toHaveTextContent("raw diagnostic");
  });

  it("reports expired session from the methods GET", async () => {
    mockApi.getAuthMethods.mockRejectedValue(Object.assign(new Error("raw diagnostic"), { status: 401, code: "AUTHENTICATION_REQUIRED" }));
    render(<AuthMethods />);
    expect(await screen.findByRole("alert")).toHaveTextContent(/сессия истекла/i);
  });
});
