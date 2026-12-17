import { apiClient } from "@/lib/api-client";
import type { AuthTokenResponse, MeResponse, SignupResponse } from "@/lib/types";

export function signup(email: string, password: string) {
  return apiClient.post<SignupResponse>("/api/auth/signup", { email, password }, {
    skipAuthInterceptor: true,
  });
}

export function login(email: string, password: string) {
  return apiClient.post<AuthTokenResponse>("/api/auth/login", { email, password }, {
    skipAuthInterceptor: true,
  });
}

export function getMe() {
  return apiClient.get<MeResponse>("/api/auth/me");
}
