import { create } from 'zustand';
import { generateId } from '@/lib/utils';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

interface ToastState {
  toasts: ToastMessage[];
  push: (type: ToastType, title: string, description?: string) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (type, title, description) => {
    const id = generateId('toast');
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, type, title, description }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (title: string, description?: string) => useToastStore.getState().push('success', title, description),
  error: (title: string, description?: string) => useToastStore.getState().push('error', title, description),
  warning: (title: string, description?: string) => useToastStore.getState().push('warning', title, description),
  info: (title: string, description?: string) => useToastStore.getState().push('info', title, description),
};
