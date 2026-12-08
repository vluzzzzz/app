import { useState } from 'react'
import { motion } from 'framer-motion'
import type { Route } from '../App'
import type { Subject } from '../lib/types'
import { useAppStore } from '../store/useAppStore'
import { AddSubjectWizard } from '../features/subjects/AddSubjectWizard'
import { FolderArt, folderRgb } from '../features/subjects/FolderArt'
import { useRamoFiles } from '../features/workspace/files'
import { ActionSheet, NameSheet } from '../features/subjects/mobile/sheets'
import { CalculatorIcon, DotsIcon, PencilIcon, PlusIcon, TrashIcon } from '../components/ui/Icons'
import { EASE } from '../lib/motion'

/*
 * Celular: pestaña Ramos. Los ramos son espacios de trabajo (carpetas,
 * documentos y su calculadora), así que se muestran como un explorador de
 * carpetas en dos columnas: carpeta del color del ramo, nombre y menú. Sin
 * notas ni estados: eso vive dentro de cada ramo.
 */
export function RamosMobile({ navigate, startAdding }: { navigate: (r: Route) => void; startAdding?: boolean }) {
  const subjects = useAppStore((s) => s.subjects)
  const updateSubject = useAppStore((s) => s.updateSubject)
  const removeSubject = useAppStore((s) => s.removeSubject)
  const [adding, setAdding] = useState(!!startAdding)
  const [menuFor, setMenuFor] = useState<Subject | null>(null)
  const [renaming, setRenaming] = useState<Subject | null>(null)

  const open = (s: Subject, tab: 'archivos' | 'calculadora' = 'archivos') => navigate({ name: 'ramo', id: s.id, tab })

  return (
    <div className="h-full overflow-y-auto px-5 pb-36 pt-6">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-[34px] font-bold leading-tight tracking-[-0.02em] text-ink">Ramos</h1>
        {!adding && (
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => setAdding(true)}
            aria-label="Agregar ramo"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-surface"
          >
            <PlusIcon className="h-6 w-6" />
          </motion.button>
        )}
      </header>

      {adding ? (
        <AddSubjectWizard
          onCancel={() => setAdding(false)}
          onDone={(id) => {
            setAdding(false)
            navigate({ name: 'ramo', id, tab: 'archivos' })
          }}
        />
      ) : subjects.length === 0 ? (
        <div className="flex flex-col items-center px-6 pt-16 text-center">
          <div className="w-28">
            <FolderArt rgb={folderRgb('gray')} sheets={0} />
          </div>
          <p className="mt-5 text-[17px] font-semibold text-ink">Todavía no tienes ramos</p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-ink/50">Crea uno para guardar sus archivos y calcular tus notas.</p>
          <motion.button
            whileTap={{ scale: 0.96 }}
            onClick={() => setAdding(true)}
            className="mt-6 h-12 rounded-full bg-ink px-6 text-[15px] font-semibold text-surface"
          >
            Agregar ramo
          </motion.button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6">
          {subjects.map((s, i) => (
            <motion.div
              key={s.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: EASE.standard, delay: Math.min(i, 8) * 0.03 }}
            >
              <RamoTile subject={s} onOpen={() => open(s)} onMenu={() => setMenuFor(s)} />
            </motion.div>
          ))}
        </div>
      )}

      <ActionSheet
        open={!!menuFor}
        onClose={() => setMenuFor(null)}
        title={menuFor?.name}
        actions={
          menuFor
            ? [
                { label: 'Abrir calculadora', icon: <CalculatorIcon />, onClick: () => open(menuFor, 'calculadora') },
                { label: 'Cambiar nombre', icon: <PencilIcon />, onClick: () => setRenaming(menuFor) },
                {
                  label: 'Eliminar ramo',
                  icon: <TrashIcon />,
                  danger: true,
                  onClick: () => {
                    if (confirm(`¿Eliminar "${menuFor.name}"? Se borran sus notas. Esta acción no se puede deshacer.`)) removeSubject(menuFor.id)
                  },
                },
              ]
            : []
        }
      />
      <NameSheet
        open={!!renaming}
        onClose={() => setRenaming(null)}
        title="Nombre del ramo"
        initial={renaming?.name ?? ''}
        onSubmit={(name) => renaming && updateSubject(renaming.id, { name })}
      />
    </div>
  )
}

function RamoTile({ subject, onOpen, onMenu }: { subject: Subject; onOpen: () => void; onMenu: () => void }) {
  const { files } = useRamoFiles(subject.id)
  const sheets = Math.min(2, files?.length ?? 0)
  return (
    <div className="relative">
      <motion.button type="button" whileTap={{ scale: 0.96 }} onClick={onOpen} className="block w-full text-left outline-none">
        <div className="px-2">
          <FolderArt rgb={folderRgb(subject.color)} sheets={sheets} />
        </div>
        {/* Dos líneas como máximo: "Algoritmo y Estructura de Datos" no agranda la carpeta. */}
        <p className="mt-2 line-clamp-2 min-h-[2.5em] pr-7 text-[15px] font-medium leading-[1.25] text-ink">{subject.name}</p>
      </motion.button>
      <button
        type="button"
        onClick={onMenu}
        aria-label={`Opciones de ${subject.name}`}
        className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full text-ink/40 active:bg-ink/[0.06]"
      >
        <DotsIcon className="h-5 w-5" />
      </button>
    </div>
  )
}
