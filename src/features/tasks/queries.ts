import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Task } from '../../types/task'
import { createTask, deleteTask, fetchTasks, updateTask } from './api'
import { nextPosition } from './position'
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

  return { create, update, remove }
}
