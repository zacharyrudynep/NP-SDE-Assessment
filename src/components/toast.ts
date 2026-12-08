import { createContext, useContext } from 'react'

export interface ToastInput {
  kind: 'success' | 'error'
  title: string
  description?: string
  action?: { label: string; onClick: () => void }
}

export const ToastContext = createContext<((t: ToastInput) => void) | null>(null)

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside <Toaster>')
  return ctx
}
