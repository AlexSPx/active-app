import React, { createContext, useContext, useEffect, useMemo, ReactNode } from 'react'
import { useAuthStore, initializeAuth } from '../stores/authStore'
import { AuthRepository } from '../lib/repositories'
import type { User, LoginRequest, RegisterRequest, UpdateUserRequest } from '../types/api'

const authRepository = new AuthRepository()

interface AuthContextType {
  isAuthenticated: boolean
  login: (credentials: LoginRequest) => Promise<void>
  register: (payload: RegisterRequest) => Promise<void>
  logout: () => Promise<void>
  updateUser: (payload: UpdateUserRequest) => Promise<User | null>
  user: User | null
  isLoading: boolean
  error: string | null
  clearError: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const user = useAuthStore((s) => s.user)
  const isLoading = useAuthStore((s) => s.isLoading)
  const error = useAuthStore((s) => s.error)
  const login = useAuthStore((s) => s.login)
  const register = useAuthStore((s) => s.register)
  const logout = useAuthStore((s) => s.logout)
  const updateUser = useAuthStore((s) => s.updateUser)
  const clearError = useAuthStore((s) => s.clearError)

  // Initialize auth state on mount
  useEffect(() => {
    // A server 401 invalidates remote access, but cached local profile access remains.
    authRepository.setUnauthorizedHandler(() => {
      useAuthStore.getState().markServerSessionInvalid()
    })

    initializeAuth().catch((error) => {
      console.error('Failed to initialize auth:', error)
    })
  }, [])

  const value = useMemo(
    () => ({
      isAuthenticated,
      login,
      register,
      logout,
      updateUser,
      user,
      isLoading,
      error,
      clearError,
    }),
    [isAuthenticated, login, register, logout, updateUser, user, isLoading, error, clearError]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
