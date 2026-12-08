import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "../../auth/AuthContext";
import apiService from "../../services/ApiService";
import type { AuthMethod, AuthMethodProvider } from "../../types/ApiService";
import { authMethodErrorMessage } from "./messages";

export function useAuthMethods(navigateToAuthorization: (url: string) => void) {
  const { invalidateSession } = useAuth() as { invalidateSession: () => void };
  const router = useRouter();
  const [methods, setMethods] = useState<AuthMethod[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingProvider, setPendingProvider] = useState<AuthMethodProvider | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiService.getAuthMethods();
      if (!response || !Array.isArray(response.methods)) throw new Error("Invalid methods response");
      setMethods(response.methods);
    } catch (requestError) {
      setMethods(null);
      setError(authMethodErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const link = useCallback(async (provider: AuthMethodProvider) => {
    if (pendingProvider) return;
    setPendingProvider(provider);
    setError("");
    try {
      const response = await apiService.linkAuthMethod(provider);
      const url = new URL(response.authorizationUrl);
      if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Invalid authorization URL");
      navigateToAuthorization(url.toString());
    } catch (requestError) {
      setError(authMethodErrorMessage(requestError));
      setPendingProvider(null);
    }
  }, [navigateToAuthorization, pendingProvider]);

  const unlink = useCallback(async (provider: AuthMethodProvider) => {
    if (pendingProvider) return;
    setPendingProvider(provider);
    setError("");
    try {
      const response = await apiService.unlinkAuthMethod(provider);
      if (!response?.unlinked) throw new Error("Invalid unlink response");
      if (response.signedOut) {
        invalidateSession();
        router.replace("/auth");
      } else {
        await reload();
      }
    } catch (requestError) {
      setError(authMethodErrorMessage(requestError));
    } finally {
      setPendingProvider(null);
    }
  }, [invalidateSession, pendingProvider, reload, router]);

  return { methods, loading, pendingProvider, error, reload, link, unlink };
}
