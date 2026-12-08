import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { describeDataError } from './errors'
import type { Task } from '../../types/task'
import { createTask, deleteTask, fetchTasks, restoreTask, updateTask } from './api'
import { nextPosition, type MovePlan } from './position'
import type { TaskValues } from './validation'

export const tasksKey = (userId: string) => ['tasks', userId] as const

export function useTasks(userId: string) {
  return useQuery({
    queryKey: tasksKey(userId),
    queryFn: fetchTasks,
    staleTime: 30_000,
    retry: 1,
  })
}

/**
 * Create, edit and delete wait for the database before updating the board, so
 * a failed save never shows data that wasn't stored. The form stays open with
 * the user's input on failure.
 */
export function useTaskMutations(userId: string) {
  const qc = useQueryClient()
  const key = tasksKey(userId)
  const current = () => qc.getQueryData<Task[]>(key) ?? []

  const create = useMutation({
    mutationFn: (values: TaskValues) => createTask({ ...values, position: nextPosition(current(), values.status) }),
    onSuccess: (task) => qc.setQueryData<Task[]>(key, (old = []) => [...old, task]),
  })

  const update = useMutation({
    mutationFn: ({ id, values, moveToEnd }: { id: string; values: TaskValues; moveToEnd: boolean }) =>
      updateTask(id, moveToEnd ? { ...values, position: nextPosition(current(), values.status) } : values),
    onSuccess: (task) => qc.setQueryData<Task[]>(key, (old = []) => old.map((t) => (t.id === task.id ? task : t))),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: (_void, id) => qc.setQueryData<Task[]>(key, (old = []) => old.filter((t) => t.id !== id)),
  })

  const restore = useMutation({
    mutationFn: (task: Task) => restoreTask(task),
    onSuccess: (task) => qc.setQueryData<Task[]>(key, (old = []) => (old.some((t) => t.id === task.id) ? old : [...old, task])),
  })

  return { create, update, remove, restore }
}

export interface MoveInput extends MovePlan {
  taskId: string
}

/**
 * Drag-and-drop moves are optimistic: the card stays where it was dropped
 * immediately, and snaps back with an error if the database rejects the save.
 * Only the tasks touched by the move are rolled back, so a failed move never
 * undoes another change that succeeded meanwhile.
 */
export function useMoveTask(userId: string, onFailure: (message: string, retry: () => void) => void) {
  const qc = useQueryClient()
  const key = tasksKey(userId)

  const mutation = useMutation({
    mutationFn: async ({ input }: { input: MoveInput; previous: Task[] }) => {
      const { taskId, status, updates } = input
      // The moved task carries the status change; any renumbered neighbours follow.
      const moved = updates.find((u) => u.id === taskId)
      const saved = await updateTask(taskId, { status, position: moved?.position })
      const others = await Promise.all(updates.filter((u) => u.id !== taskId).map((u) => updateTask(u.id, { position: u.position })))
      return [saved, ...others]
    },
    onError: (error, { input, previous }) => {
      const originals = new Map(previous.map((t) => [t.id, t]))
      qc.setQueryData<Task[]>(key, (old = []) => old.map((t) => originals.get(t.id) ?? t)) // roll back
      // A renumbering move may have partly succeeded: resync with the database.
      if (input.updates.length > 1) void qc.invalidateQueries({ queryKey: key })
      onFailure(describeDataError(error), () => moveTask(input))
    },
    onSuccess: (rows) => {
      const byId = new Map(rows.map((r) => [r.id, r]))
      qc.setQueryData<Task[]>(key, (old = []) => old.map((t) => byId.get(t.id) ?? t))
    },
  })

  /** Applies the move to the cache synchronously (no flicker on drop), then saves it. */
  function moveTask(input: MoveInput) {
    const touched = new Map(input.updates.map((u) => [u.id, u.position]))
    touched.set(input.taskId, touched.get(input.taskId) ?? NaN)
    const previous = (qc.getQueryData<Task[]>(key) ?? []).filter((t) => touched.has(t.id))
    void qc.cancelQueries({ queryKey: key })
    qc.setQueryData<Task[]>(key, (old = []) =>
      old.map((t) => {
        if (!touched.has(t.id)) return t
        const position = touched.get(t.id)
        return {
          ...t,
          position: position === undefined || Number.isNaN(position) ? t.position : position,
          status: t.id === input.taskId ? input.status : t.status,
        }
      }),
    )
    mutation.mutate({ input, previous })
  }

  return { moveTask, isPending: mutation.isPending }
}
