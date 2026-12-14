import { useEffect } from 'react'
import { create } from 'zustand'
import { call, errorText, SocialError, type BropStatus, type Economy, type MyProfile, type PersonalizationStatus, type Wallet } from '../../lib/social'

type Status = 'idle' | 'loading' | 'ready' | 'error'

type SocialState = {
  status: Status
  errorCode: string | null
  profile: MyProfile | null
  wallet: Wallet | null
  unread: number
  /** Avisos de Campus sin leer. */
  notices: number
  economy: Economy | null
  /** Acceso y récords de Brop, calculados por el servidor. */
  brop: BropStatus | null
  /** Desbloqueos permanentes de personalización. */
  unlocks: PersonalizationStatus | null
  toast: { id: number; text: string } | null
  refresh: () => Promise<void>
  setProfile: (p: MyProfile) => void
  setWallet: (w: Wallet) => void
  setNotices: (n: number) => void
  setBrop: (b: BropStatus | null) => void
  setUnlocks: (u: PersonalizationStatus | null) => void
  notify: (text: string) => void
}

/**
 * Estado de la comunidad que comparten la barra lateral y las páginas: perfil
 * social, billetera de brods y mensajes sin leer. No se guarda en el
 * dispositivo: siempre viene del servidor.
 */
export const useSocial = create<SocialState>((set, get) => ({
  status: 'idle',
  errorCode: null,
  profile: null,
  wallet: null,
  unread: 0,
  notices: 0,
  economy: null,
  brop: null,
  unlocks: null,
  toast: null,
  async refresh() {
    if (get().status === 'idle') set({ status: 'loading' })
    try {
      const r = await call<{ profile: MyProfile | null; wallet: Wallet; unread: number; economy?: Economy | null; brop?: BropStatus | null; unlocks?: PersonalizationStatus | null; notifications?: number }>('me')
      set({
        status: 'ready',
        errorCode: null,
        profile: r.profile,
        wallet: r.wallet,
        unread: r.unread,
        notices: r.notifications ?? 0,
        economy: r.economy ?? get().economy,
        brop: r.brop ?? get().brop,
        unlocks: r.unlocks ?? get().unlocks,
      })
    } catch (e) {
      set({ status: get().profile ? 'ready' : 'error', errorCode: e instanceof SocialError ? e.code : 'ERROR_SERVIDOR' })
    }
  },
  setProfile: (profile) => set({ profile }),
  setWallet: (wallet) => set({ wallet }),
  setNotices: (notices) => set({ notices }),
  setBrop: (brop) => set({ brop }),
  setUnlocks: (unlocks) => set({ unlocks }),
  notify(text) {
    const id = Date.now()
    set({ toast: { id, text } })
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 3200)
  },
}))

/** ¿Tiene lo mínimo para entrar al muro y a las pautas? */
export const hasCommunityProfile = (p: MyProfile | null) => !!(p?.handle && p.universidad && p.carrera)

/** Valores por defecto mientras no llega la configuración del servidor. */
export const DEFAULT_ECONOMY: Economy = {
  welcome: 50,
  reward_doc: 10,
  reward_eval: 15,
  price_doc: 10,
  price_eval: 15,
  commission_pct: 20,
  hold_hours: 72,
  eval_tipos: ['prueba', 'examen', 'control'],
}

/** Precio de un documento: el que fijó el servidor, o el de su tipo. */
export function priceOf(doc: { price?: number | null; tipo: string }, eco: Economy | null): number {
  if (doc.price != null) return doc.price
  const e = eco ?? DEFAULT_ECONOMY
  return e.eval_tipos.includes(doc.tipo) ? e.price_eval : e.price_doc
}

/** Saldo que se puede gastar (regalados + ganados). */
export const spendable = (w: Wallet | null) => (w ? w.promo + w.earned : 0)

/** Carga la comunidad al abrir la app y la refresca cada minuto y al volver a la pestaña. */
export function useSocialBoot() {
  const refresh = useSocial((s) => s.refresh)
  useEffect(() => {
    void refresh()
    const t = setInterval(() => void refresh(), 60_000)
    const onFocus = () => void refresh()
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(t)
      window.removeEventListener('focus', onFocus)
    }
  }, [refresh])
}

/** Ejecuta una acción y muestra el error como aviso si falla. Devuelve null si falló. */
export async function attempt<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (e) {
    useSocial.getState().notify(errorText(e))
    return null
  }
}
