type IconProps = { className?: string }

export function PlusIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function ChevronRight({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 6 6 6-6 6" />
    </svg>
  )
}

export function ChevronLeft({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m15 6-6 6 6 6" />
    </svg>
  )
}

export function ShareIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="m8 6.5 4-3.5 4 3.5" />
      <path d="M6 11H5a1.5 1.5 0 0 0-1.5 1.5V19A1.5 1.5 0 0 0 5 20.5h14A1.5 1.5 0 0 0 20.5 19v-6.5A1.5 1.5 0 0 0 19 11h-1" />
    </svg>
  )
}

export function ChevronDown({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

export function DoorIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="6" y="3" width="12" height="18" rx="1.5" />
      <path d="M14.5 12h.01" />
    </svg>
  )
}

export function PencilIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
      <path d="M14.5 5.5l3 3" />
    </svg>
  )
}

export function PinIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  )
}

export function TrashIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

export function SettingsIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  )
}

export function CheckIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  )
}

export function HomeIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V21h14V9.5" />
    </svg>
  )
}

export function CalculatorIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="2" width="16" height="20" rx="3" />
      <path d="M8 6h8" />
      <path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15v4M8 19h4" />
    </svg>
  )
}

export function ClockIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4.5" width="18" height="16" rx="3" />
      <path d="M3 9h18M8 2.5v4M16 2.5v4" />
    </svg>
  )
}

/* ---- Íconos de nav: MISMO path, en línea (inactivo) o relleno (activo) ---- */

const NAV_PATHS = {
  inicio:
    'M3.6 11.1 12 3.6l8.4 7.5c.22.2.36.48.36.78V19.4a1.6 1.6 0 0 1-1.6 1.6H4.84a1.6 1.6 0 0 1-1.6-1.6v-7.52c0-.3.14-.58.36-.78Z',
  ramos:
    'M3.5 7.2A2.2 2.2 0 0 1 5.7 5h3.6c.6 0 1.15.25 1.56.68L12.3 7.2h6a2.2 2.2 0 0 1 2.2 2.2v8.4a2.2 2.2 0 0 1-2.2 2.2H5.7a2.2 2.2 0 0 1-2.2-2.2Z',
  calculadora:
    'M7 2.6h10A2.4 2.4 0 0 1 19.4 5v14A2.4 2.4 0 0 1 17 21.4H7A2.4 2.4 0 0 1 4.6 19V5A2.4 2.4 0 0 1 7 2.6ZM8.4 5.9h7.2v2.7H8.4ZM9.4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0ZM12.6 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0ZM9.4 16a1 1 0 1 0 2 0 1 1 0 1 0-2 0ZM12.6 16a1 1 0 1 0 2 0 1 1 0 1 0-2 0Z',
  horario:
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM11.1 7.6a.9.9 0 0 1 1.8 0v3.93l2.63 2.63a.9.9 0 0 1-1.27 1.27l-2.9-2.9a.9.9 0 0 1-.26-.63Z',
  calendario:
    'M6.4 5h11.2A2.4 2.4 0 0 1 20 7.4v10.2A2.4 2.4 0 0 1 17.6 20H6.4A2.4 2.4 0 0 1 4 17.6V7.4A2.4 2.4 0 0 1 6.4 5ZM6.4 9.2h11.2v.9H6.4ZM8.2 12.8a.95.95 0 1 0 1.9 0 .95.95 0 1 0-1.9 0ZM12.05 12.8a.95.95 0 1 0 1.9 0 .95.95 0 1 0-1.9 0ZM15.9 12.8a.95.95 0 1 0 1.9 0 .95.95 0 1 0-1.9 0Z',
}

export function NavIcon({
  name,
  filled,
  className,
}: {
  name: keyof typeof NAV_PATHS
  filled?: boolean
  className?: string
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      fillRule="evenodd"
      clipRule="evenodd"
    >
      <path d={NAV_PATHS[name]} />
    </svg>
  )
}

/* ---- Variantes RELLENAS (para el tab activo de la nav) ---- */

export function HomeFilledIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.35 3.05a1 1 0 0 1 1.3 0l8 6.86A1 1 0 0 1 21 10.67V20a1 1 0 0 1-1 1h-4.5v-5a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v5H4a1 1 0 0 1-1-1v-9.33a1 1 0 0 1 .35-.76z" />
    </svg>
  )
}

export function CalculatorFilledIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      <path d="M7 2h10a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm1 4a1 1 0 0 0-1 1v1.6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1H8zm.6 6.9a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zm3.4 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zm3.4 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zM8.6 16.6a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2zm3.4 0a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2z" />
    </svg>
  )
}

export function ClockFilledIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 5a1 1 0 1 0-2 0v5a1 1 0 0 0 .3.7l3 3a1 1 0 0 0 1.4-1.42L13 11.6V7z" />
    </svg>
  )
}

export function CalendarFilledIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" clipRule="evenodd">
      <path d="M8 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1a3 3 0 0 1 3 3H4a3 3 0 0 1 3-3V3a1 1 0 0 1 1-1zM4 9h16v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V9zm4 3a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm4 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm4 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" />
    </svg>
  )
}

export function PaletteIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a9 9 0 1 0 0 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1-.24-.27-.39-.62-.39-1 0-.83.67-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.42-4.03-8-9-8Z" />
      <circle cx="7.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="7.5" r="1" fill="currentColor" stroke="none" />
      <circle cx="16.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function StarIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />
    </svg>
  )
}

export function ReloadIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v5h-5" />
    </svg>
  )
}

export function SunIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

export function MoonIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
    </svg>
  )
}

export function UserIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  )
}

export function LogoutIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5M21 12H9" />
    </svg>
  )
}

export function FileUploadIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5" />
      <path d="M12 18v-6M9.5 14.5 12 12l2.5 2.5" />
    </svg>
  )
}

export function TrendingUpIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 17l6-6 4 4 8-8" />
      <path d="M17 7h4v4" />
    </svg>
  )
}

export function PercentIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 5 5 19" />
      <circle cx="7.5" cy="7.5" r="2.5" />
      <circle cx="16.5" cy="16.5" r="2.5" />
    </svg>
  )
}

export function ScaleIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v18M7 21h10M12 5 5 8m7-3 7 3" />
      <path d="M2 12 5 8l3 4a3 3 0 0 1-6 0ZM16 12l3-4 3 4a3 3 0 0 1-6 0Z" />
    </svg>
  )
}

export function TargetIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function AlertIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </svg>
  )
}

export function XCircleIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="m15 9-6 6M9 9l6 6" />
    </svg>
  )
}

export function CheckCircleIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12 2.5 2.5 4.5-5" />
    </svg>
  )
}

export function FolderIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7a2 2 0 0 1 2-2h3.6a2 2 0 0 1 1.4.6L11.4 7H19a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  )
}

export function DotsIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <circle cx="5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="19" cy="12" r="1.8" />
    </svg>
  )
}

export function BellIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.7 21a2 2 0 0 1-3.4 0" />
    </svg>
  )
}

export function PrinterIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9V3h12v6" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="7" rx="1" />
    </svg>
  )
}

export function ChatBubbleIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />
    </svg>
  )
}

export function MicIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3.5" />
    </svg>
  )
}

export function PaperclipIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m21.4 11.05-8.9 8.9a5.5 5.5 0 0 1-7.8-7.8l8.9-8.9a3.7 3.7 0 0 1 5.2 5.2l-8.9 8.9a1.9 1.9 0 0 1-2.7-2.7l8.2-8.2" />
    </svg>
  )
}

export function ArrowUpRightIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 17 17 7" />
      <path d="M8.5 7H17v8.5" />
    </svg>
  )
}

export function BookIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4.5 18.5v-13A2.5 2.5 0 0 1 7 3h12.5v18H7a2.5 2.5 0 0 1 0-5h12.5" />
    </svg>
  )
}

const strokeIcon = (d: string[], width = 2) =>
  function Icon({ className }: IconProps) {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
        {d.map((p) => (
          <path key={p} d={p} />
        ))}
      </svg>
    )
  }

/** Moneda de brods: círculo con una "b". */

export const MessageIcon = strokeIcon(['M20.5 12a8.5 8.5 0 0 1-12.6 7.45L3.5 20.5l1.05-4.2A8.5 8.5 0 1 1 20.5 12z'])
export const UsersIcon = strokeIcon([
  'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20',
  'M10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  'M20 20v-1.5a3.5 3.5 0 0 0-2.6-3.38',
  'M15.5 4.6a3.5 3.5 0 0 1 0 6.8',
])
export const FileTextIcon = strokeIcon([
  'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
  'M14 3v5h5',
  'M9 13h6M9 17h4',
])
export const SendIcon = strokeIcon(['M21 3 10.5 13.5', 'M21 3l-6.5 18-4-7.5-7.5-4z'])
export const ThumbUpIcon = strokeIcon([
  'M7 11v9H4.5A1.5 1.5 0 0 1 3 18.5v-6A1.5 1.5 0 0 1 4.5 11z',
  'M7 11l4-7.5a2.2 2.2 0 0 1 2.9 2.6L13 10h5.3a2 2 0 0 1 2 2.4l-1.3 6A2 2 0 0 1 17 20H7',
])
export const FlagIcon = strokeIcon(['M5 21V4', 'M5 4h11l-2 4 2 4H5'])
export const SearchIcon = strokeIcon(['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'm20 20-4-4'])
export const LockIcon = strokeIcon(['M6 11h12v9H6z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'])
export const DownloadIcon = strokeIcon(['M12 4v11', 'm7.5 10.5 4.5 4.5 4.5-4.5', 'M5 20h14'])
export const UploadIcon = strokeIcon(['M12 16V5', 'm7.5 9.5 4.5-4.5 4.5 4.5', 'M5 20h14'])
export const CloseIcon = strokeIcon(['M6 6l12 12M18 6 6 18'], 2.2)
export const ReplyIcon = strokeIcon(['M9 14 4 9l5-5', 'M4 9h10a6 6 0 0 1 6 6v4'])
export const FeedbackIcon = strokeIcon(['M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-5 4z', 'M12 7.5v3.5', 'M12 13.6h.01'])
export const ArrowUpIcon = strokeIcon(['M12 19V5', 'm5.5 11.5 6.5-6.5 6.5 6.5'], 2.2)
export const ChatPlusIcon = strokeIcon([
  'M20 11.5a8 8 0 0 1-11.9 7L4 19.6l1.1-3.9A8 8 0 1 1 20 11.5z',
  'M12 8.5v6M9 11.5h6',
])
export const SidebarIcon = strokeIcon(['M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M9.5 4v16'])
export const LayersIcon = strokeIcon(['m12 3.5 8.5 4.5-8.5 4.5L3.5 8z', 'm3.5 12 8.5 4.5 8.5-4.5', 'm3.5 16 8.5 4.5 8.5-4.5'])
export const FileImportIcon = strokeIcon([
  'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z',
  'M14 3v5h5',
  'M12 11v6m-3-3 3 3 3-3',
])
export const PlanIcon = strokeIcon([
  'M6.4 5h11.2A2.4 2.4 0 0 1 20 7.4v10.2a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 17.6V7.4A2.4 2.4 0 0 1 6.4 5z',
  'M8 3v4M16 3v4M4 10h16',
  'm9 15 2 2 4-4',
])
export const FileSearchIcon = strokeIcon([
  'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4',
  'M14 3v5h5v2',
  'M16.5 19a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.3 18.8 20.5 21',
])
export const FolderOutlineIcon = strokeIcon(['M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z'], 1.8)
export const FolderPlusIcon = strokeIcon([
  'M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z',
  'M12 10.5v5M9.5 13h5',
], 1.8)
export const PinOutlineIcon = strokeIcon(['M9 4h6l-1 5 3 3v1H7v-1l3-3z', 'M12 13v7'], 1.8)

// --- Espacio de trabajo de documentos ---
export const MinusIcon = strokeIcon(['M5 12h14'], 2.2)
export const CursorIcon = strokeIcon(['M5.5 3.5 18 10l-5.6 1.9L10 17.5z', 'm12.4 11.9 4.6 4.6'], 1.8)
export const HandIcon = strokeIcon([
  'M8 12.5V6.2a1.5 1.5 0 0 1 3 0v5',
  'M11 11V4.7a1.5 1.5 0 0 1 3 0V11',
  'M14 11V6.2a1.5 1.5 0 0 1 3 0V14a6.5 6.5 0 0 1-6.5 6.5h-.6a6 6 0 0 1-4.6-2.2L3.6 15.9a1.5 1.5 0 0 1 2.2-2l2.2 2.1',
], 1.8)
export const CropIcon = strokeIcon(['M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8', 'M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8', 'M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16', 'M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16', 'M11 4h2M11 20h2M4 11v2M20 11v2'], 1.8)
export const FullscreenIcon = strokeIcon(['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5'], 1.8)
export const ExitFullscreenIcon = strokeIcon(['M9 4v5H4', 'M20 9h-5V4', 'M15 20v-5h5', 'M4 15h5v5'], 1.8)
export const MaximizeIcon = strokeIcon(['M14 4h6v6', 'M20 4l-7 7', 'M10 20H4v-6', 'M4 20l7-7'], 1.8)
export const MinimizeIcon = strokeIcon(['M20 4l-6 6', 'M14 5v5h5', 'M4 20l6-6', 'M10 19v-5H5'], 1.8)
export const CopyIcon = strokeIcon(['M9 9h10v11H9z', 'M15 9V5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H9'], 1.8)
export const LayoutSingleIcon = strokeIcon(['M4.5 5.5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z'], 1.8)
export const LayoutTwoIcon = strokeIcon(['M4.5 5.5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z', 'M12 4.5v15'], 1.8)
export const LayoutColumnsIcon = strokeIcon(['M3.5 5.5h4.5v13H3.5z', 'M9.75 5.5h4.5v13h-4.5z', 'M16 5.5h4.5v13H16z'], 1.8)
export const PanelLeftIcon = strokeIcon(['M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M9.5 4v16', 'M6.3 8h1.4M6.3 11h1.4'], 1.8)
export const UndoIcon = strokeIcon(['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'], 1.8)
export const RedoIcon = strokeIcon(['m15 14 5-5-5-5', 'M20 9H9.5a5.5 5.5 0 0 0 0 11H13'], 1.8)
export const HeadingIcon = strokeIcon(['M5 5h10M10 5v14', 'M14 12h6M17 12v7'], 1.9)
export const TextIcon = strokeIcon(['M5 6h14M5 10.5h14M5 15h9'], 1.9)
export const PageBreakIcon = strokeIcon(['M6 9V4.5h12V9', 'M6 15v4.5h12V15', 'M3.5 12h2M8 12h2M14 12h2M18.5 12h2'], 1.8)
export const GripIcon = strokeIcon(['M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01'], 3)
export const EyeIcon = strokeIcon(['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z', 'M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'], 1.8)
export const CollectionIcon = strokeIcon(['M6 5a1.5 1.5 0 0 1 1.5-1.5H15l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 19z', 'M9 9.5h3.5v3.5H9zM9 16h7M14.5 10h2'], 1.8)

/* --- Explorador de archivos y ajustes --- */
export const ListIcon = strokeIcon(['M8 6h12M8 12h12M8 18h12', 'M4 6h.01M4 12h.01M4 18h.01'], 2)
export const GridIcon = strokeIcon(['M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z'], 1.8)
export const GalleryIcon = strokeIcon(['M3.5 5.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z', 'M4 16.5 9 12l3.5 3 3-2.5 4.5 4', 'M15.5 8.5h.01'], 1.7)
export const SortIcon = strokeIcon(['M7 4v16', 'm3.5 16.5 3.5 3.5 3.5-3.5', 'M14 7h6M14 12h4.5M14 17h3'], 1.8)
export const KeyboardIcon = strokeIcon(['M3.5 6.5h17v11h-17z', 'M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M6.5 13.5h.01M10 13.5h.01M13.5 13.5h.01M17 13.5h.01M8 16h8'], 2)
export const ImageIcon = strokeIcon(['M4 5.5a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5z', 'm4.5 16 4.5-4.5 3 3 3.5-3.5 4 4', 'M15.5 8.5h.01'], 1.8)
export const SlidesIcon = strokeIcon(['M4 4.5h16v11H4z', 'M12 15.5V19', 'M8.5 21h7'], 1.8)
export const SheetIcon = strokeIcon(['M4.5 4.5h15v15h-15z', 'M4.5 9.5h15M4.5 14.5h15M9.5 4.5v15M14.5 4.5v15'], 1.6)
export const VideoIcon = strokeIcon(['M4 6.5a1.5 1.5 0 0 1 1.5-1.5h9A1.5 1.5 0 0 1 16 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 17.5z', 'm16 10 4-2.5v9L16 14'], 1.8)
export const ArchiveIcon = strokeIcon(['M3.5 5.5h17v4h-17z', 'M5 9.5h14v9h-14z', 'M9.5 13h5'], 1.8)
export const HelpIcon = strokeIcon(['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.2 9a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.2-2.8 4', 'M12 17.5h.01'], 1.8)
export const InfoIcon = strokeIcon(['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 11v5', 'M12 8h.01'], 1.8)
export const DatabaseIcon = strokeIcon(['M4 6.5c0-1.4 3.6-2.5 8-2.5s8 1.1 8 2.5-3.6 2.5-8 2.5-8-1.1-8-2.5z', 'M4 6.5v5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-5', 'M4 11.5v5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-5'], 1.7)
export const SparklesIcon = strokeIcon(['M12 3.5 13.6 9 19 10.5 13.6 12 12 17.5 10.4 12 5 10.5 10.4 9z', 'M18.5 14.5 19.3 17l2.5.8-2.5.8-.8 2.5-.8-2.5-2.5-.8 2.5-.8z'], 1.7)
export const ShieldIcon = strokeIcon(['M12 3.5 19 6v6c0 4.4-3 7.5-7 9-4-1.5-7-4.6-7-9V6z', 'M9.5 12l1.8 1.8 3.4-3.6'], 1.8)
export const ShieldPlainIcon = strokeIcon(['M12 3.5 19 6v6c0 4.4-3 7.5-7 9-4-1.5-7-4.6-7-9V6z'], 1.8)

/* ---- Campus ---- */
export const LibraryIcon = strokeIcon(['M4.5 4.5h3.5v15H4.5z', 'M10 4.5h3.5v15H10z', 'm15.6 5.3 3.3-.9 3.1 14.6-3.3.8z'], 1.8)
export const HeartIcon = strokeIcon(['M12 20.2s-7.6-4.6-9-9.6C2 7 4.3 4.3 7.2 4.3c2 0 3.5 1.1 4.8 2.9 1.3-1.8 2.8-2.9 4.8-2.9 2.9 0 5.2 2.7 4.2 6.3-1.4 5-9 9.6-9 9.6z'], 1.8)
export const BookmarkIcon = strokeIcon(['M6.5 4.5h11a1 1 0 0 1 1 1v14.6l-6.5-4.4-6.5 4.4V5.5a1 1 0 0 1 1-1z'], 1.8)

/**
 * Brop: el personaje en pleno salto sobre la línea del suelo. Trazo único,
 * monocromo, para la navegación.
 */
export function BropIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2.5 19.5h19" />
      <path d="M7.4 16.4c-2.2-2.7-1.3-6.5 1.9-7.9 2.8-1.2 5.9.2 6.7 3.1.6 2.1-.3 4-2.1 5" />
      <path d="M9.8 9.6c-.6-1.7.3-3.2 2-3.6 1.4-.3 2.7.6 3 1.9" />
      <path d="M5.9 12.8H3.4M4.9 9.5 3 8.2" />
      <circle cx="14.6" cy="8.9" r=".7" fill="currentColor" stroke="none" />
    </svg>
  )
}

/**
 * Símbolo oficial de los Brods: un ticket horizontal con un mordisco a cada lado
 * (mismo radio y altura, espejados), dos ojos y la esquina doblada, todo en
 * espacio negativo. Silueta sólida con `currentColor`: toma el color del texto y
 * funciona en claro y oscuro. Pensado para 12 a 32 px; el tamaño por defecto es
 * el de la fuente (1em de alto), o se define con `className` / `size`.
 */
export function BrodIcon({ className, size }: IconProps & { size?: number }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      fillRule="evenodd"
      aria-hidden
    >
      <path d="M3.3 4.7H18.6Q19.1 4.7 19.5 5.1L22.55 8.15Q23 8.6 23 9.2V9.6A2.4 2.4 0 0 0 23 14.4V17A2.3 2.3 0 0 1 20.7 19.3H3.3A2.3 2.3 0 0 1 1 17V14.4A2.4 2.4 0 0 0 1 9.6V7A2.3 2.3 0 0 1 3.3 4.7ZM8.15 10.8A1.5 1.5 0 0 1 11.15 10.8V13.2A1.5 1.5 0 0 1 8.15 13.2ZM12.85 10.8A1.5 1.5 0 0 1 15.85 10.8V13.2A1.5 1.5 0 0 1 12.85 13.2ZM18.6 6.3V8.2Q18.6 8.7 19.1 8.7H21.15Q21.7 8.7 21.35 8.3L19 5.95Q18.6 5.6 18.6 6.3Z" />
    </svg>
  )
}
