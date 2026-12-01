import axios, { InternalAxiosRequestConfig } from "axios";

export type BackendType = "vercel" | "render";

export const getVercelBackendUrl = (): string => {
  if (process.env.NEXT_PUBLIC_VERCEL_BACKEND_URL) {
    return process.env.NEXT_PUBLIC_VERCEL_BACKEND_URL.trim().replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    return "";
  }
  return "https://nexus-enterprise-intelligence-platform.vercel.app";
};

export const getRenderBackendUrl = (): string => {
  return (
    process.env.NEXT_PUBLIC_RENDER_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "https://nexus-enterprise-intelligence-platform.onrender.com"
  )
    .trim()
    .replace(/\/+$/, "");
};

// Set Vercel as the default active backend so the app is always up and instant
let activeBackend: BackendType = "vercel";

export const getActiveBackend = (): BackendType => {
  if (typeof window !== "undefined") {
    const saved = sessionStorage.getItem("nexus_active_backend") as BackendType | null;
    if (saved === "render" || saved === "vercel") {
      activeBackend = saved;
      return saved;
    }
    if (process.env.NEXT_PUBLIC_PRIMARY_BACKEND === "render") {
      activeBackend = "render";
      return "render";
    }
  }
  return activeBackend;
};

export const setActiveBackend = (backend: BackendType) => {
  activeBackend = backend;
  if (typeof window !== "undefined") {
    sessionStorage.setItem("nexus_active_backend", backend);
    window.dispatchEvent(
      new CustomEvent("nexus_backend_change", {
        detail: { backend, url: getActiveBackendUrl(), name: getActiveBackendName() },
      }),
    );
  }
};

export const getActiveBackendUrl = (): string => {
  return getActiveBackend() === "vercel" ? getVercelBackendUrl() : getRenderBackendUrl();
};

export const getActiveBackendName = (): string => {
  const backend = getActiveBackend();
  if (backend === "vercel") {
    return "Vercel Service (Active)";
  }
  const renderUrl = getRenderBackendUrl();
  return renderUrl.replace("https://", "");
};

export const getApiBase = (): string => {
  return getActiveBackendUrl();
};

export const api = axios.create({
  baseURL: "/edge-api",
  timeout: 45000,
  withCredentials: true,
});

interface CustomRequestConfig extends InternalAxiosRequestConfig {
  _retryWithFallback?: boolean;
  _customBaseURL?: boolean;
}

// 1. Request Interceptor: route browser requests via server-side /edge-api proxy
// so HttpOnly session cookies and RENDER_INTERNAL_SECRET are handled server-side.
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const customConfig = config as CustomRequestConfig;
  const targetBackend = getActiveBackend();

  if (typeof window !== "undefined") {
    if (!customConfig._customBaseURL) {
      customConfig.baseURL = "/edge-api";
    }
    customConfig.headers["x-nexus-target"] = targetBackend;
  } else if (!customConfig._customBaseURL) {
    customConfig.baseURL = getActiveBackendUrl();
  }

  return customConfig;
});

// 2. Response Interceptor: automatic failover between backends + 401 session reset
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as CustomRequestConfig | undefined;
    if (!originalRequest) {
      return Promise.reject(error);
    }

    const currentBackend = getActiveBackend();
    const status = error.response?.status;
    const isNetworkError = !error.response;
    const isServerError =
      status !== undefined && [500, 502, 503, 504].includes(status);
    const isRenderRejected =
      currentBackend === "render" && status !== undefined && [403, 404].includes(status);
    const isTimeout =
      error.code === "ECONNABORTED" ||
      (error.message && error.message.toLowerCase().includes("timeout"));

    const shouldFailover =
      (isNetworkError || isServerError || isRenderRejected || isTimeout) &&
      !originalRequest._retryWithFallback;

    if (shouldFailover) {
      const targetBackend: BackendType = currentBackend === "vercel" ? "render" : "vercel";
      const targetUrl =
        typeof window !== "undefined"
          ? "/edge-api"
          : targetBackend === "vercel"
            ? getVercelBackendUrl()
            : getRenderBackendUrl();

      console.warn(
        `[Nexus API Failover] Current backend (${currentBackend}) failed (${error.message || error.response?.status}). Switching to ${targetBackend}...`,
      );

      originalRequest._retryWithFallback = true;
      setActiveBackend(targetBackend);

      originalRequest.baseURL = targetUrl;
      originalRequest._customBaseURL = true;
      if (typeof window !== "undefined") {
        originalRequest.headers["x-nexus-target"] = targetBackend;
      }

      return api.request(originalRequest);
    }

    const requestUrl = originalRequest.url || "";
    if (
      status === 401 &&
      typeof window !== "undefined" &&
      !requestUrl.includes("/api/v1/auth/")
    ) {
      window.dispatchEvent(new Event("auth:unauthorized"));
    }

    return Promise.reject(error);
  },
);
