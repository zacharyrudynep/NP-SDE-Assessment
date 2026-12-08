import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CircleAlert, Plus, RotateCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { COLUMNS, STATUS_LABEL, type ColumnDef } from '../features/tasks/columns'
import { dueState, todayIso } from '../features/tasks/dates'
import { describeDataError } from '../features/tasks/errors'
import { planMove, tasksInColumn } from '../features/tasks/position'
import { isFiltering, matchesFilters, NO_FILTERS } from '../features/tasks/filters'
import { useLabels, useMembers, useMoveTask, useTasks } from '../features/tasks/queries'
import { useFilters } from '../features/tasks/useFilters'
import { TASK_STATUSES, type Task, type TaskStatus } from '../types/task'
import { FilterBar } from './FilterBar'
import { TaskCard, TaskCardOverlay, type CardLookups } from './TaskCard'
import { TeamButton, TeamPanel } from './TeamPanel'
import { TaskDialog, type DialogState } from './TaskDialog'
import { useToast } from './toast'

type ColumnItems = Record<TaskStatus, string[]>

const columnId = (status: TaskStatus) => `column:${status}`
const isStatus = (value: string): value is TaskStatus => (TASK_STATUSES as readonly string[]).includes(value)

function groupIds(tasks: readonly Task[]): ColumnItems {
  return Object.fromEntries(TASK_STATUSES.map((s) => [s, tasksInColumn(tasks, s).map((t) => t.id)])) as ColumnItems
}

/** Which column an id belongs to: a column droppable id or a task id. */
function containerOf(id: UniqueIdentifier, items: ColumnItems): TaskStatus | null {
  const key = String(id)
  if (key.startsWith('column:')) {
    const status = key.slice('column:'.length)
    return isStatus(status) ? status : null
  }
  return TASK_STATUSES.find((s) => items[s].includes(key)) ?? null
}

/**
 * Arrow Left/Right jump straight to the neighbouring column (dnd-kit's default
 * can need two presses); Up/Down reorder within a column as usual.
 */
const boardKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const { collisionRect, droppableRects } = args.context
  if ((event.code === 'ArrowRight' || event.code === 'ArrowLeft') && collisionRect) {
    const centerX = collisionRect.left + collisionRect.width / 2
    const index = TASK_STATUSES.findIndex((s) => {
      const r = droppableRects.get(columnId(s))
      return r && centerX >= r.left && centerX <= r.left + r.width
    })
    const next = TASK_STATUSES[index + (event.code === 'ArrowRight' ? 1 : -1)]
    const rect = next && droppableRects.get(columnId(next))
    event.preventDefault()
    if (index === -1 || !rect) return args.currentCoordinates
    return { x: rect.left + 8, y: rect.top + 40 }
  }
  return sortableKeyboardCoordinates(event, args)
}

export function Board({ userId }: { userId: string }) {
  const { data: tasks, isPending, isError, error, refetch, isRefetching } = useTasks(userId)
  const [dialog, setDialog] = useState<DialogState>(null)
  const toast = useToast()

  // While dragging, the board renders from this local copy so cards can move
  // between columns live. It is null when nothing is being dragged.
  const [dragItems, setDragItems] = useState<ColumnItems | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const dragOrigin = useRef<TaskStatus | null>(null)
  const lastDragEnd = useRef(0)

  const move = useMoveTask(userId, (message, retry) =>
    toast({ kind: 'error', title: "Couldn't move the task", description: `${message} The card was put back.`, action: { label: 'Try again', onClick: retry } }),
  )

  const { filters: rawFilters, update: updateFilters, set: setFilters } = useFilters()
  const { data: labels } = useLabels(userId)
  const labelsById = useMemo(() => new Map((labels ?? []).map((l) => [l.id, l])), [labels])
  const labelUsage = useMemo(() => countIds(tasks, (t) => t.label_ids), [tasks])
  const { data: members } = useMembers(userId)
  const membersById = useMemo(() => new Map((members ?? []).map((m) => [m.id, m])), [members])
  const memberUsage = useMemo(() => countIds(tasks, (t) => t.assignee_ids), [tasks])
  const lookups: CardLookups = useMemo(() => ({ labels: labelsById, members: membersById }), [labelsById, membersById])
  const [teamOpen, setTeamOpen] = useState(false)
  // Ignore label or member ids in the URL that no longer exist (e.g. deleted ones).
  const filters = useMemo(
    () => ({
      ...rawFilters,
      labels: labels ? rawFilters.labels.filter((id) => labelsById.has(id)) : rawFilters.labels,
      assignees: members ? rawFilters.assignees.filter((id) => membersById.has(id)) : rawFilters.assignees,
    }),
    [rawFilters, labels, labelsById, members, membersById],
  )
  const filtering = isFiltering(filters)
  const visibleTasks = useMemo(() => {
    if (!tasks || !filtering) return tasks
    const today = todayIso()
    return tasks.filter((t) => matchesFilters(t, filters, today))
  }, [tasks, filters, filtering])

  const byId = useMemo(() => new Map((tasks ?? []).map((t) => [t.id, t])), [tasks])
  const items = useMemo(() => dragItems ?? (visibleTasks ? groupIds(visibleTasks) : null), [dragItems, visibleTasks])
  const activeTask = activeId ? byId.get(activeId) : undefined
  const overColumn = activeId && items ? containerOf(activeId, items) : null

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), // a click still opens the card
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }), // long-press; swipes still scroll
    useSensor(KeyboardSensor, {
      coordinateGetter: boardKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] }, // Enter opens the card
    }),
  )

  const openCreate = (status: TaskStatus = 'todo') => setDialog({ mode: 'create', status })
  const openEdit = useCallback((task: Task) => {
    if (Date.now() - lastDragEnd.current < 250) return // ignore the click that ends a drag
    setDialog({ mode: 'edit', task })
  }, [])

  const handleDragStart = ({ active }: DragStartEvent) => {
    if (!visibleTasks) return
    const grouped = groupIds(visibleTasks)
    setDragItems(grouped)
    setActiveId(String(active.id))
    dragOrigin.current = containerOf(active.id, grouped)
  }

  // Move the card into another column as soon as it crosses over.
  const handleDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    setDragItems((prev) => {
      if (!prev) return prev
      const from = containerOf(active.id, prev)
      const to = containerOf(over.id, prev)
      if (!from || !to || from === to) return prev
      const id = String(active.id)
      const target = prev[to]
      const overIndex = target.indexOf(String(over.id))
      const insertAt = overIndex === -1 ? target.length : overIndex
      return {
        ...prev,
        [from]: prev[from].filter((x) => x !== id),
        [to]: [...target.slice(0, insertAt), id, ...target.slice(insertAt)],
      }
    })
  }

  const finishDrag = () => {
    setDragItems(null)
    setActiveId(null)
    dragOrigin.current = null
    lastDragEnd.current = Date.now()
  }

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    const current = dragItems
    const origin = dragOrigin.current
    finishDrag()
    if (!over || !current || !tasks || !visibleTasks || !origin) return

    const id = String(active.id)
    const status = containerOf(id, current)
    if (!status) return

    // Reorder inside the destination column if the card was dropped on another card.
    let ordered = current[status]
    const from = ordered.indexOf(id)
    const to = ordered.indexOf(String(over.id))
    if (to !== -1 && from !== to) ordered = arrayMove(ordered, from, to)

    const original = groupIds(visibleTasks)
    const unchanged = status === origin && ordered.join() === original[status].join()
    if (unchanged) return

    const positions = new Map(tasks.map((t) => [t.id, t.position]))
    move.moveTask({ taskId: id, ...planMove(id, status, ordered, positions) })
  }

  // "N" opens a new task, unless the user is typing or a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"], dialog[open]')) return
      if (!tasks || dialog || activeId) return
      e.preventDefault()
      setDialog({ mode: 'create', status: 'todo' })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tasks, dialog, activeId])

  // Mobile: track which column is in view, and let the tabs scroll to one.
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [visibleColumn, setVisibleColumn] = useState<TaskStatus>('todo')
  const scrollFrame = useRef(0)
  const onBoardScroll = () => {
    cancelAnimationFrame(scrollFrame.current)
    scrollFrame.current = requestAnimationFrame(() => {
      const el = scrollerRef.current
      if (!el) return
      const center = el.scrollLeft + el.clientWidth / 2
      const sections = [...el.querySelectorAll<HTMLElement>('[data-column]')]
      const current = sections.find((s) => s.offsetLeft <= center && center < s.offsetLeft + s.offsetWidth)
      const status = current?.dataset.column
      if (status && isStatus(status)) setVisibleColumn(status)
    })
  }
  const scrollToColumn = (status: TaskStatus) => {
    const el = scrollerRef.current
    const section = el?.querySelector<HTMLElement>(`[data-column="${status}"]`)
    if (!el || !section) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ left: section.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft), behavior: reduce ? 'auto' : 'smooth' })
    setVisibleColumn(status)
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over && items ? `${titleOf(active.id)} is over ${STATUS_LABEL[containerOf(over.id, items) ?? 'todo']}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over && items ? `${titleOf(active.id)} dropped in ${STATUS_LABEL[containerOf(over.id, items) ?? 'todo']}.` : `${titleOf(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${titleOf(active.id)} was cancelled. It is back where it started.`,
  }
  function titleOf(id: UniqueIdentifier) {
    return `task "${byId.get(String(id))?.title ?? ''}"`
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pt-5 pb-3 sm:px-6 sm:pt-7 sm:pb-5">
        <div className="flex items-center justify-between gap-4 lg:gap-6">
          <div className="min-w-0 shrink-0">
            <p className="font-quest text-[10px] tracking-[0.35em] text-accent uppercase">Quest log</p>
            <h1 className="mt-1 font-quest text-xl font-bold sm:text-2xl">My board</h1>
          </div>
          {/* Wide screens: stats sit in the header row, leaving more height for the board. */}
          <div className="hidden min-w-0 flex-1 lg:block">
            <BoardStats tasks={tasks} compact />
          </div>
          <div className="flex shrink-0 items-center gap-2">
          <TeamButton members={members ?? []} onClick={() => setTeamOpen(true)} />
          <button
            type="button"
            onClick={() => openCreate()}
            disabled={!tasks}
            aria-keyshortcuts="n"
            className="btn-primary shrink-0 px-3.5 py-2 text-sm"
          >
            <Plus className="size-4" aria-hidden />
            New task
            <kbd className="ml-1 hidden rounded border border-black/20 px-1 font-sans text-[11px] leading-4 font-medium sm:inline">N</kbd>
          </button>
          </div>
        </div>
        <div className="lg:hidden">
          <BoardStats tasks={tasks} />
        </div>
        {tasks && tasks.length > 0 && (
          <FilterBar
            labels={labels ?? []}
            members={members ?? []}
            filters={filters}
            onChange={updateFilters}
            onReset={() => setFilters(NO_FILTERS)}
            shown={visibleTasks?.length ?? 0}
            total={tasks.length}
          />
        )}
        {filtering && tasks && tasks.length > 0 && visibleTasks?.length === 0 && (
          <div role="status" className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-dashed border-line-strong px-4 py-3 text-sm text-fg-muted">
            <span>No tasks match these filters.</span>
            <button type="button" onClick={() => setFilters(NO_FILTERS)} className="font-quest text-xs font-bold text-accent hover:text-accent-hover">
              Clear filters
            </button>
          </div>
        )}
      </div>

      <p id="dnd-instructions" className="sr-only">
        Press Enter to open the task. Press Space to pick it up, use the arrow keys to move it between columns, then
        press Space again to drop it, or Escape to cancel.
      </p>

      {isError && !tasks ? (
        <div className="px-4 sm:px-6">
          <div role="alert" className="mx-auto mt-10 max-w-md rounded-xl border border-line bg-surface p-6 text-center shadow-card">
            <span className="mx-auto grid size-10 place-items-center rounded-full bg-red-50 dark:bg-red-500/10">
              <CircleAlert className="size-5 text-red-600 dark:text-red-400" aria-hidden />
            </span>
            <h2 className="mt-3 font-quest text-base font-bold">Couldn't load your tasks</h2>
            <p className="mt-1 text-sm leading-relaxed text-fg-muted">{describeDataError(error)}</p>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isRefetching}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-sm font-medium transition-colors hover:bg-surface-hover disabled:opacity-60"
            >
              <RotateCw className={`size-3.5 ${isRefetching ? 'animate-spin' : ''}`} aria-hidden />
              Try again
            </button>
          </div>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
          accessibility={{ announcements, screenReaderInstructions: { draggable: '' } }}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
          onDragCancel={finishDrag}
        >
          <ColumnTabs items={items} active={visibleColumn} onSelect={scrollToColumn} />
          <div
            ref={scrollerRef}
            onScroll={onBoardScroll}
            className="no-scrollbar relative flex min-h-0 flex-1 snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-4 sm:scroll-px-6 sm:px-6 sm:pb-6 md:snap-none lg:grid lg:grid-cols-4 lg:gap-4"
            aria-busy={isPending}
          >
            {COLUMNS.map((column) => (
              <Column
                key={column.status}
                column={column}
                tasks={items ? (items[column.status].map((id) => byId.get(id)).filter(Boolean) as Task[]) : null}
                boardEmpty={tasks?.length === 0}
                filtering={filtering}
                lookups={lookups}
                isDropTarget={overColumn === column.status}
                isDragging={activeId !== null}
                onAdd={() => openCreate(column.status)}
                onOpen={openEdit}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
            {activeTask ? <TaskCardOverlay task={activeTask} lookups={lookups} /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <TaskDialog state={dialog} userId={userId} labels={labels ?? []} usage={labelUsage} members={members ?? []} onClose={() => setDialog(null)} />
      <TeamPanel open={teamOpen} userId={userId} members={members ?? []} usage={memberUsage} onClose={() => setTeamOpen(false)} />
    </div>
  )
}

/** Stat tiles in the Main Quest style: big gold numbers over small-caps labels. */
function BoardStats({ tasks, compact = false }: { tasks: Task[] | undefined; compact?: boolean }) {
  const today = todayIso()
  const stats = tasks
    ? {
        total: tasks.length,
        active: tasks.filter((t) => t.status === 'in_progress' || t.status === 'in_review').length,
        done: tasks.filter((t) => t.status === 'done').length,
        overdue: tasks.filter((t) => t.status !== 'done' && t.due_date && dueState(t.due_date, today) === 'overdue').length,
      }
    : null
  const tiles = [
    { label: 'Total tasks', short: 'Total', value: stats?.total },
    { label: 'In progress', short: 'In progress', value: stats?.active },
    { label: 'Completed', short: 'Done', value: stats?.done },
    { label: 'Overdue', short: 'Overdue', value: stats?.overdue, alert: !!stats?.overdue },
  ]
  return (
    <dl className={compact ? 'mx-auto grid max-w-3xl grid-cols-4 gap-3' : 'mt-4 grid grid-cols-4 gap-2 sm:mt-5 sm:gap-3'}>
      {tiles.map((t) => (
        <div
          key={t.label}
          className={`rounded-xl border px-2 text-center ${compact ? 'py-2' : 'py-2.5 sm:py-3.5'} ${
            t.alert ? 'border-red-500/30 bg-red-500/[0.07]' : 'border-line bg-surface/60'
          }`}
        >
          <dt className="sr-only">{t.label}</dt>
          <dd className={`font-quest leading-none font-bold tabular-nums ${compact ? 'text-[22px]' : 'text-xl sm:text-[28px]'} ${t.alert ? 'text-red-500 dark:text-red-400' : 'text-gold'}`}>
            {t.value ?? '–'}
          </dd>
          <dd aria-hidden className={`mt-1.5 font-quest text-fg-subtle uppercase ${compact ? 'text-[10px] tracking-[0.1em] sm:tracking-[0.16em]' : 'text-[9px] tracking-[0.02em] whitespace-nowrap sm:text-[11px] sm:tracking-[0.18em]'}`}>
            <span className="sm:hidden">{t.short}</span>
            <span className="hidden sm:inline">{t.label}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Mobile only: one column fills the screen; these tabs (or a swipe) switch columns. */
function ColumnTabs({ items, active, onSelect }: { items: ColumnItems | null; active: TaskStatus; onSelect: (s: TaskStatus) => void }) {
  return (
    <nav aria-label="Columns" className="px-4 pb-3 md:hidden">
      <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-xl border border-line bg-surface-sunken p-1">
        {COLUMNS.map((c) => {
          const selected = c.status === active
          return (
            <button
              key={c.status}
              type="button"
              aria-current={selected ? 'true' : undefined}
              onClick={() => onSelect(c.status)}
              className={`flex flex-1 shrink-0 items-center justify-center gap-1 rounded-lg px-2 py-1.5 font-quest text-[11px] font-bold whitespace-nowrap transition-colors ${
                selected ? 'bg-accent-soft text-accent ring-1 ring-accent-line' : 'text-fg-muted hover:text-fg'
              }`}
            >
              {c.title}
              <span className="tabular-nums text-fg-subtle">{items ? items[c.status].length : ''}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

function Column({
  column,
  tasks,
  boardEmpty,
  filtering,
  lookups,
  isDropTarget,
  isDragging,
  onAdd,
  onOpen,
}: {
  column: ColumnDef
  tasks: Task[] | null
  boardEmpty: boolean
  filtering: boolean
  lookups: CardLookups
  isDropTarget: boolean
  isDragging: boolean
  onAdd: () => void
  onOpen: (task: Task) => void
}) {
  const { setNodeRef } = useDroppable({ id: columnId(column.status), data: { type: 'column' } })
  const headingId = `col-${column.status}`

  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      data-column={column.status}
      data-drop-target={isDropTarget || undefined}
      className={`flex min-h-0 w-[calc(100vw-2rem)] shrink-0 snap-start flex-col rounded-xl border p-1.5 transition-[background-color,border-color] duration-150 md:w-72 lg:w-auto ${
        isDropTarget ? 'border-accent-line bg-accent-soft' : 'border-line bg-surface-sunken/70'
      }`}
    >
      <header className="flex items-center gap-2 px-2 pt-1.5 pb-2.5">
        <span className={`size-2 rounded-full ${column.dot}`} aria-hidden />
        <h2 id={headingId} className="font-quest text-[13px] font-bold">{column.title}</h2>
        <span className="min-w-5 rounded-full border border-accent-line bg-accent-soft px-1.5 py-px text-center text-[11px] font-semibold tabular-nums text-accent">
          {tasks ? tasks.length : '–'}
          <span className="sr-only"> tasks</span>
        </span>
        <button
          type="button"
          onClick={onAdd}
          disabled={!tasks}
          aria-label={`Add task to ${column.title}`}
          className="ml-auto grid size-7 place-items-center rounded-md text-fg-subtle transition-colors hover:bg-surface hover:text-fg disabled:opacity-40"
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </header>

      {tasks === null ? (
        <ColumnSkeleton />
      ) : (
        <SortableContext id={columnId(column.status)} items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {/* Scrolls on its own so long columns don't stretch the page; min-h keeps empty columns droppable. */}
          <ul className="-mx-1 flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-1 pt-px pb-1">
            {tasks.map((task) => (
              <TaskCard key={task.id} task={task} lookups={lookups} onOpen={onOpen} />
            ))}
            {tasks.length === 0 &&
              (isDragging ? (
                <li
                  aria-hidden
                  className={`grid h-24 place-items-center rounded-lg border border-dashed text-sm transition-colors ${
                    isDropTarget ? 'border-accent text-accent' : 'border-line-strong text-fg-subtle'
                  }`}
                >
                  Drop here
                </li>
              ) : filtering ? (
                <li className="rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-fg-subtle">No matching tasks</li>
              ) : (
                <li>
                  <EmptyColumn column={column} boardEmpty={boardEmpty} onAdd={onAdd} />
                </li>
              ))}
          </ul>
        </SortableContext>
      )}
    </section>
  )
}

function EmptyColumn({ column, boardEmpty, onAdd }: { column: ColumnDef; boardEmpty: boolean; onAdd: () => void }) {
  // The first column of an empty board doubles as the onboarding prompt.
  if (boardEmpty && column.status === 'todo') {
    return (
      <div className="rounded-lg border border-line bg-surface px-5 py-8 text-center shadow-card">
        <EmptyIllustration />
        <p className="mt-4 font-quest text-base font-bold">Your quest log is empty</p>
        <p className="mx-auto mt-1 max-w-56 text-sm leading-relaxed text-fg-muted">
          Add your first task, then drag it across the board as work moves along.
        </p>
        <p aria-hidden className="mt-4 flex items-center justify-center gap-2 text-[10px] text-accent">
          <span className="h-px w-10 bg-linear-to-r from-transparent to-accent-line" />✦ ✦ ✦
          <span className="h-px w-10 bg-linear-to-l from-transparent to-accent-line" />
        </p>
        <button
          type="button"
          onClick={onAdd}
          className="btn-primary mt-4 px-4 py-2 text-sm"
        >
          <Plus className="size-4" aria-hidden />
          Create a task
        </button>
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={onAdd}
      className="group w-full rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-sm text-fg-subtle transition-colors hover:border-accent-line hover:bg-surface hover:text-fg-muted"
    >
      {column.emptyHint}
      <span className="mt-1 flex items-center justify-center gap-1 font-quest text-xs font-bold text-accent">
        <Plus className="size-3.5" aria-hidden />
        Add a task
      </span>
    </button>
  )
}

/** Three stacked cards, drawn with the theme tokens so it works in light and dark. */
function EmptyIllustration() {
  return (
    <svg viewBox="0 0 120 72" className="mx-auto h-16 w-auto" aria-hidden>
      <rect x="22" y="6" width="76" height="18" rx="5" className="fill-surface-sunken stroke-line" />
      <rect x="14" y="27" width="92" height="20" rx="5" className="fill-surface stroke-line-strong" />
      <rect x="22" y="34" width="36" height="4" rx="2" className="fill-line-strong" />
      <rect x="84" y="33" width="14" height="6" rx="3" className="fill-accent-soft" />
      <rect x="22" y="50" width="76" height="16" rx="5" className="fill-surface-sunken stroke-line" />
      <circle cx="104" cy="16" r="9" className="fill-accent" />
      <path d="M104 12v8M100 16h8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function ColumnSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="rounded-lg border border-line bg-surface p-3 shadow-card">
          <div className="h-3.5 w-3/4 animate-pulse rounded bg-surface-sunken" />
          <div className="mt-2 h-3 w-1/2 animate-pulse rounded bg-surface-sunken" />
          <div className="mt-4 h-4 w-14 animate-pulse rounded bg-surface-sunken" />
        </div>
      ))}
    </div>
  )
}

/** How many tasks use each id (for "used by N tasks" warnings before deleting). */
function countIds(tasks: readonly Task[] | undefined, pick: (t: Task) => readonly string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const t of tasks ?? []) for (const id of pick(t)) counts.set(id, (counts.get(id) ?? 0) + 1)
  return counts
}
