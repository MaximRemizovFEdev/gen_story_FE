import { useState } from "react";
import { useAuth } from "../../auth/AuthContext";

type HomeAuth = {
  user: { phone: string | null } | null;
  logout: () => Promise<void>;
};

export function useHomePage() {
  const [booksPortalTarget, setBooksPortalTarget] = useState<HTMLElement | null>(null);
  const [logoutError, setLogoutError] = useState("");
  const { user, logout } = useAuth() as HomeAuth;

  const handleLogout = async () => {
    setLogoutError("");
    try {
      await logout();
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Не удалось выйти");
    }
  };

  return { booksPortalTarget, setBooksPortalTarget, user, logoutError, handleLogout };
}
