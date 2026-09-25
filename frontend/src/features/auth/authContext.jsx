import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, } from "react";
import { useNavigate } from "react-router-dom";
import { authService } from "./auth.service";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();

  const getUserFromResponse = (response) => {
    return (
      response?.data?.data?.user ||
      response?.data?.data ||
      response?.data?.user ||
      null
    );
  };

  // 1. useCallback prevents this function from being recreated on every render
  const checkAuth = useCallback(async () => {
    try {
      const response = await authService.getMe();
      setUser(getUserFromResponse(response));
    } catch (error) {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();

    const handleLogout = () => {
      setUser(null);
    };

    window.addEventListener("auth:logout", handleLogout);
    return () => window.removeEventListener("auth:logout", handleLogout);
  }, [checkAuth]);

  // 2. Add error handling and bubble errors up to the UI component
  const login = useCallback(async (credentials) => {
    try {
      const response = await authService.login(credentials);
      const userData = getUserFromResponse(response);
      setUser(userData);
      return userData;
    } catch (error) {
      console.error("Login failed:", error);
      throw error; // Let the calling component handle the error (e.g., show a toast)
    }
  }, []);

  const register = useCallback(async (data) => {
    try {
      const response = await authService.register(data);
      const userData = getUserFromResponse(response);
      setUser(userData);
      return userData;
    } catch (error) {
      console.error("Registration failed:", error);
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch (err) {
      console.warn("Logout API failed, forcing local logout:", err);
    } finally {
      setUser(null);
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  // 3. useMemo completely prevents consumers from re-rendering unless these specific dependencies change
  const value = useMemo(
    () => ({
      user,
      isAuthenticated: !!user,
      isLoading,
      login,
      register,
      logout,
      checkAuth,
    }),
    [user, isLoading, login, register, logout, checkAuth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an <AuthProvider>");
  }
  return context;
};
