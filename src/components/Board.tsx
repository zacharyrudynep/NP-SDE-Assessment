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
import { useCallback, useMemo, useRef, useState } from 'react'
import { COLUMNS, STATUS_LABEL, type ColumnDef } from '../features/tasks/columns'
import { describeDataError } from '../features/tasks/errors'
import { planMove, tasksInColumn } from '../features/tasks/position'
import { useMoveTask, useTasks } from '../features/tasks/queries'
import { TASK_STATUSES, type Task, type TaskStatus } from '../types/task'
import { TaskCard, TaskCardOverlay } from './TaskCard'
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

  const byId = useMemo(() => new Map((tasks ?? []).map((t) => [t.id, t])), [tasks])
  const items = useMemo(() => dragItems ?? (tasks ? groupIds(tasks) : null), [dragItems, tasks])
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
    if (!tasks) return
    const grouped = groupIds(tasks)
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
    if (!over || !current || !tasks || !origin) return

    const id = String(active.id)
    const status = containerOf(id, current)
    if (!status) return

    // Reorder inside the destination column if the card was dropped on another card.
    let ordered = current[status]
    const from = ordered.indexOf(id)
    const to = ordered.indexOf(String(over.id))
    if (to !== -1 && from !== to) ordered = arrayMove(ordered, from, to)

    const original = groupIds(tasks)
    const unchanged = status === origin && ordered.join() === original[status].join()
    if (unchanged) return

    const positions = new Map(tasks.map((t) => [t.id, t.position]))
    move.moveTask({ taskId: id, ...planMove(id, status, ordered, positions) })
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
      <div className="flex items-end justify-between gap-4 px-4 pt-6 pb-4 sm:px-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">My board</h1>
          <p className="mt-0.5 text-sm text-neutral-500 dark:text-neutral-400">
            {tasks ? `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}` : 'Loading tasks…'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          disabled={!tasks}
          className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50"
        >
          <Plus className="size-4" aria-hidden />
          New task
        </button>
      </div>

      <p id="dnd-instructions" className="sr-only">
        Press Enter to open the task. Press Space to pick it up, use the arrow keys to move it between columns, then
        press Space again to drop it, or Escape to cancel.
      </p>

      {isError && !tasks ? (
        <div className="px-4 sm:px-6">
          <div role="alert" className="mx-auto mt-10 max-w-md rounded-xl border border-neutral-200 bg-white p-6 text-center dark:border-neutral-800 dark:bg-neutral-900">
            <CircleAlert className="mx-auto size-6 text-red-500" aria-hidden />
            <h2 className="mt-3 text-base font-semibold">Couldn't load your tasks</h2>
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{describeDataError(error)}</p>
            <button
              type="button"
              onClick={() => refetch()}
              disabled={isRefetching}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:hover:bg-neutral-800"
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
          <div
            className="flex min-h-0 flex-1 snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-6 sm:px-6 lg:grid lg:snap-none lg:grid-cols-4"
            aria-busy={isPending}
          >
            {COLUMNS.map((column) => (
              <Column
                key={column.status}
                column={column}
                tasks={items ? (items[column.status].map((id) => byId.get(id)).filter(Boolean) as Task[]) : null}
                boardEmpty={tasks?.length === 0}
                isDropTarget={overColumn === column.status}
                isDragging={activeId !== null}
                onAdd={() => openCreate(column.status)}
                onOpen={openEdit}
              />
            ))}
          </div>
          <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}>
            {activeTask ? <TaskCardOverlay task={activeTask} /> : null}
          </DragOverlay>
        </DndContext>
      )}

      <TaskDialog state={dialog} userId={userId} onClose={() => setDialog(null)} />
    </div>
  )
}

function Column({
  column,
  tasks,
  boardEmpty,
  isDropTarget,
  isDragging,
  onAdd,
  onOpen,
}: {
  column: ColumnDef
  tasks: Task[] | null
  boardEmpty: boolean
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
      data-drop-target={isDropTarget || undefined}
      className={`flex w-[85vw] max-w-80 shrink-0 snap-start flex-col rounded-xl p-2 ring-2 ring-inset transition-[background-color,box-shadow] duration-150 sm:w-72 lg:w-auto lg:max-w-none ${
        isDropTarget
          ? 'bg-indigo-50 ring-indigo-400/60 dark:bg-indigo-500/10 dark:ring-indigo-400/40'
          : 'bg-neutral-100/70 ring-transparent dark:bg-neutral-900/60'
      }`}
    >
      <header className="flex items-center gap-2 px-2 pt-1 pb-2">
        <span className={`size-2 rounded-full ${column.dot}`} aria-hidden />
        <h2 id={headingId} className="text-sm font-semibold">{column.title}</h2>
        <span className="rounded-full bg-neutral-200/80 px-1.5 text-xs font-medium tabular-nums text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
          {tasks ? tasks.length : '–'}
          <span className="sr-only"> tasks</span>
        </span>
        <button
          type="button"
          onClick={onAdd}
          disabled={!tasks}
          aria-label={`Add task to ${column.title}`}
          className="ml-auto rounded-md p-1 text-neutral-500 hover:bg-neutral-200 hover:text-neutral-800 disabled:opacity-40 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
        >
          <Plus className="size-4" aria-hidden />
        </button>
      </header>

      {tasks === null ? (
        <ColumnSkeleton />
      ) : (
        <SortableContext id={columnId(column.status)} items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {/* min-h keeps an empty column a usable drop zone */}
          <ul className="flex min-h-24 flex-1 flex-col gap-2">
            {tasks.map((task) => (
              <TaskCard key={task.id} task={task} onOpen={onOpen} />
            ))}
            {tasks.length === 0 &&
              (isDragging ? (
                <li aria-hidden className={`grid h-24 place-items-center rounded-lg border border-dashed text-sm ${isDropTarget ? 'border-indigo-400 text-indigo-600 dark:text-indigo-300' : 'border-neutral-300 text-neutral-400 dark:border-neutral-700'}`}>
                  Drop here
                </li>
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
      <div className="rounded-lg border border-dashed border-neutral-300 px-4 py-8 text-center dark:border-neutral-700">
        <p className="text-sm font-medium">Your board is empty</p>
        <p className="mt-1 text-sm text-neutral-500 dark:text-neutral-400">Create your first task to get started.</p>
        <button
          type="button"
          onClick={onAdd}
          className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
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
      className="w-full rounded-lg border border-dashed border-neutral-300 px-4 py-6 text-center text-sm text-neutral-500 transition hover:border-neutral-400 hover:text-neutral-700 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-200"
    >
      {column.emptyHint}
      <span className="mt-1 block font-medium text-indigo-600 dark:text-indigo-400">Add a task</span>
    </button>
  )
}

function ColumnSkeleton() {
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div key={i} className="animate-pulse rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="h-3.5 w-3/4 rounded bg-neutral-200 dark:bg-neutral-800" />
          <div className="mt-2 h-3 w-1/2 rounded bg-neutral-100 dark:bg-neutral-800/70" />
          <div className="mt-4 h-4 w-14 rounded bg-neutral-100 dark:bg-neutral-800/70" />
        </div>
      ))}
    </div>
  )
}
