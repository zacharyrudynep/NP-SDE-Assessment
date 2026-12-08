import { CircleAlert, Plus, RotateCw } from 'lucide-react'
import { useState } from 'react'
import { COLUMNS, type ColumnDef } from '../features/tasks/columns'
import { describeDataError } from '../features/tasks/errors'
import { tasksInColumn } from '../features/tasks/position'
import { useTasks } from '../features/tasks/queries'
import type { Task, TaskStatus } from '../types/task'
import { TaskCard } from './TaskCard'
import { TaskDialog, type DialogState } from './TaskDialog'

export function Board({ userId }: { userId: string }) {
  const { data: tasks, isPending, isError, error, refetch, isRefetching } = useTasks(userId)
  const [dialog, setDialog] = useState<DialogState>(null)

  const openCreate = (status: TaskStatus = 'todo') => setDialog({ mode: 'create', status })
  const openEdit = (task: Task) => setDialog({ mode: 'edit', task })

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
          disabled={isPending || isError}
          className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:opacity-50"
        >
          <Plus className="size-4" aria-hidden />
          New task
        </button>
      </div>

      {isError ? (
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
        <div
          className="flex min-h-0 flex-1 snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-6 sm:px-6 lg:grid lg:snap-none lg:grid-cols-4"
          aria-busy={isPending}
        >
          {COLUMNS.map((column) => (
            <Column
              key={column.status}
              column={column}
              tasks={tasks ? tasksInColumn(tasks, column.status) : null}
              boardEmpty={tasks?.length === 0}
              onAdd={() => openCreate(column.status)}
              onOpen={openEdit}
            />
          ))}
        </div>
      )}

      <TaskDialog state={dialog} userId={userId} onClose={() => setDialog(null)} />
    </div>
  )
}

function Column({
  column,
  tasks,
  boardEmpty,
  onAdd,
  onOpen,
}: {
  column: ColumnDef
  tasks: Task[] | null
  boardEmpty: boolean
  onAdd: () => void
  onOpen: (task: Task) => void
}) {
  const headingId = `col-${column.status}`
  return (
    <section
      aria-labelledby={headingId}
      className="flex w-[85vw] max-w-80 shrink-0 snap-start flex-col rounded-xl bg-neutral-100/70 p-2 sm:w-72 lg:w-auto lg:max-w-none dark:bg-neutral-900/60"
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
      ) : tasks.length === 0 ? (
        <EmptyColumn column={column} boardEmpty={boardEmpty} onAdd={onAdd} />
      ) : (
        <ul className="flex flex-col gap-2">
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} onOpen={onOpen} />
          ))}
        </ul>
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
      className="rounded-lg border border-dashed border-neutral-300 px-4 py-6 text-center text-sm text-neutral-500 transition hover:border-neutral-400 hover:text-neutral-700 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-neutral-600 dark:hover:text-neutral-200"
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
