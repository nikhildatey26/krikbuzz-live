import { createContext, useContext, useMemo, useState } from "react";
import { api } from "../api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("krikbuzz_user") || "null"); }
    catch { return null; }
  });

  async function authenticate(path, payload) {
    const { data } = await api.post(`/api/auth/${path}`, payload);
    localStorage.setItem("krikbuzz_token", data.token);
    localStorage.setItem("krikbuzz_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem("krikbuzz_token");
    localStorage.removeItem("krikbuzz_user");
    setUser(null);
  }

  const value = useMemo(() => ({
    user,
    signup: payload => authenticate("signup", payload),
    login: payload => authenticate("login", payload),
    logout
  }), [user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
