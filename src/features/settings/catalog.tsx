import type { ReactNode } from 'react'
import {
  ArchiveIcon,
  BellIcon,
  BookIcon,
  CalendarIcon,
  ChatBubbleIcon,
  CoinIcon,
  DatabaseIcon,
  FolderOutlineIcon,
  HelpIcon,
  InfoIcon,
  KeyboardIcon,
  LockIcon,
  PaletteIcon,
  ScaleIcon,
  SettingsIcon,
  ShieldPlainIcon,
  SparklesIcon,
  UserIcon,
} from '../../components/ui/Icons'

export type SettingsSectionId =
  | 'perfil'
  | 'cuenta'
  | 'plan'
  | 'general'
  | 'apariencia'
  | 'notificaciones'
  | 'atajos'
  | 'semestre'
  | 'escala'
  | 'calendario'
  | 'archivos'
  | 'brody'
  | 'ia'
  | 'almacenamiento'
  | 'chats'
  | 'privacidad'
  | 'ayuda'
  | 'acerca'

export type SettingsSection = {
  id: SettingsSectionId
  label: string
  icon: ReactNode
  title: string
  description: string
}

export const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: 'perfil', label: 'Perfil', icon: <UserIcon />, title: 'Perfil', description: 'Tu nombre, foto y datos de estudiante.' },
  { id: 'cuenta', label: 'Cuenta y seguridad', icon: <ShieldPlainIcon />, title: 'Cuenta y seguridad', description: 'La sesión con la que entras a Brody.' },
  { id: 'plan', label: 'Plan y Brods', icon: <CoinIcon />, title: 'Plan y Brods', description: 'Tu plan de Brody y los Brods disponibles.' },

  { id: 'general', label: 'General', icon: <SettingsIcon />, title: 'General', description: 'Preferencias generales de la aplicación.' },
  { id: 'apariencia', label: 'Apariencia', icon: <PaletteIcon />, title: 'Apariencia', description: 'Tema, color de la barra lateral y color de acento.' },
  { id: 'notificaciones', label: 'Notificaciones', icon: <BellIcon />, title: 'Notificaciones', description: 'Qué avisos quieres ver y con cuánta anticipación.' },
  { id: 'atajos', label: 'Atajos de teclado', icon: <KeyboardIcon />, title: 'Atajos de teclado', description: 'Las combinaciones que funcionan en Brody.' },

  { id: 'semestre', label: 'Semestre', icon: <BookIcon />, title: 'Semestre', description: 'Datos del semestre en curso.' },
  { id: 'escala', label: 'Escala de notas', icon: <ScaleIcon />, title: 'Escala de notas', description: 'La escala que se aplica a los ramos nuevos.' },
  { id: 'calendario', label: 'Calendario y horario', icon: <CalendarIcon />, title: 'Calendario y horario', description: 'Cómo se muestran tu horario y tus fechas.' },
  { id: 'archivos', label: 'Archivos y documentos', icon: <FolderOutlineIcon />, title: 'Archivos y documentos', description: 'Dónde están tus archivos y cómo abrirlos.' },

  { id: 'brody', label: 'Preferencias de Brody', icon: <SparklesIcon />, title: 'Preferencias de Brody', description: 'Cómo responde Brody y qué contexto usa.' },
  { id: 'ia', label: 'Uso de IA', icon: <ChatBubbleIcon />, title: 'Uso de IA', description: 'Consumo y límites de la inteligencia artificial.' },

  { id: 'almacenamiento', label: 'Almacenamiento', icon: <DatabaseIcon />, title: 'Almacenamiento', description: 'El espacio que ocupan tus archivos.' },
  { id: 'chats', label: 'Chats archivados', icon: <ArchiveIcon />, title: 'Chats archivados', description: 'Conversaciones que guardaste.' },
  { id: 'privacidad', label: 'Privacidad', icon: <LockIcon />, title: 'Privacidad', description: 'Tus datos y cómo empezar de cero.' },

  { id: 'ayuda', label: 'Ayuda', icon: <HelpIcon />, title: 'Ayuda', description: 'Guías y soporte de Brody.' },
  { id: 'acerca', label: 'Acerca de Brody', icon: <InfoIcon />, title: 'Acerca de Brody', description: 'Versión e información de la aplicación.' },
]

export const SETTINGS_GROUPS: { label: string; ids: SettingsSectionId[] }[] = [
  { label: 'Cuenta', ids: ['perfil', 'cuenta', 'plan'] },
  { label: 'Aplicación', ids: ['general', 'apariencia', 'notificaciones', 'atajos'] },
  { label: 'Académico', ids: ['semestre', 'escala', 'calendario', 'archivos'] },
  { label: 'Inteligencia artificial', ids: ['brody', 'ia'] },
  { label: 'Datos y privacidad', ids: ['almacenamiento', 'chats', 'privacidad'] },
  { label: 'Soporte', ids: ['ayuda', 'acerca'] },
]

export const settingsSection = (id?: string | null): SettingsSection | undefined =>
  SETTINGS_SECTIONS.find((s) => s.id === id)
