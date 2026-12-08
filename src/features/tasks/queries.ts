import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { describeDataError } from './errors'
import type { Label, LabelColor, Task, TaskComment, TeamMember } from '../../types/task'
import {
  createComment,
  createLabel,
  createMember,
  createTask,
  deleteComment,
  deleteLabel,
  deleteMember,
  deleteTask,
  fetchActivity,
  fetchComments,
  fetchLabels,
  fetchMembers,
  fetchTasks,
  restoreTask,
  saveTaskWithLinks,
  updateTask,
  type TaskLinks,
} from './api'
import { nextPosition, type MovePlan } from './position'
import type { TaskValues } from './validation'

export const tasksKey = (userId: string) => ['tasks', userId] as const
export const labelsKey = (userId: string) => ['labels', userId] as const
export const activityKey = (taskId: string) => ['activity', taskId] as const
export const membersKey = (userId: string) => ['members', userId] as const
export const commentsKey = (taskId: string) => ['comments', taskId] as const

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
    mutationFn: ({ values, links }: { values: TaskValues; links?: TaskLinks }) =>
      saveTaskWithLinks(() => createTask({ ...values, position: nextPosition(current(), values.status) }), links),
    onSuccess: (task) => qc.setQueryData<Task[]>(key, (old = []) => [...old, task]),
  })

  const update = useMutation({
    mutationFn: ({ id, values, moveToEnd, links }: { id: string; values: TaskValues; moveToEnd: boolean; links?: TaskLinks }) =>
      saveTaskWithLinks(() => updateTask(id, moveToEnd ? { ...values, position: nextPosition(current(), values.status) } : values), links),
    onSuccess: (task) => {
      qc.setQueryData<Task[]>(key, (old = []) => old.map((t) => (t.id === task.id ? task : t)))
      void qc.invalidateQueries({ queryKey: activityKey(task.id) })
    },
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: (_void, id) => qc.setQueryData<Task[]>(key, (old = []) => old.filter((t) => t.id !== id)),
  })

  const restore = useMutation({
    mutationFn: (task: Task) =>
      restoreTask(
        task,
        new Set((qc.getQueryData<Label[]>(labelsKey(userId)) ?? []).map((l) => l.id)),
        new Set((qc.getQueryData<TeamMember[]>(membersKey(userId)) ?? []).map((m) => m.id)),
      ),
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
      void qc.invalidateQueries({ queryKey: activityKey(taskId) })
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

export function useLabels(userId: string) {
  return useQuery({ queryKey: labelsKey(userId), queryFn: fetchLabels, staleTime: 60_000, retry: 1 })
}

export function useLabelMutations(userId: string) {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: ({ name, color }: { name: string; color: LabelColor }) => createLabel(name, color),
    onSuccess: (label) => qc.setQueryData<Label[]>(labelsKey(userId), (old = []) => [...old, label]),
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteLabel(id),
    onSuccess: (_void, id) => {
      qc.setQueryData<Label[]>(labelsKey(userId), (old = []) => old.filter((l) => l.id !== id))
      // The database removed the label from every task (on delete cascade); mirror that.
      qc.setQueryData<Task[]>(tasksKey(userId), (old = []) =>
        old.map((t) => (t.label_ids.includes(id) ? { ...t, label_ids: t.label_ids.filter((l) => l !== id) } : t)),
      )
    },
  })
  return { create, remove }
}

export function useActivity(taskId: string | null) {
  return useQuery({
    queryKey: activityKey(taskId ?? 'none'),
    queryFn: () => fetchActivity(taskId as string),
    enabled: !!taskId,
    staleTime: 0,
  })
}

export function useMembers(userId: string) {
  return useQuery({ queryKey: membersKey(userId), queryFn: fetchMembers, staleTime: 60_000, retry: 1 })
}

export function useMemberMutations(userId: string) {
  const qc = useQueryClient()
  const create = useMutation({
    mutationFn: ({ name, color }: { name: string; color: LabelColor }) => createMember(name, color),
    onSuccess: (member) => qc.setQueryData<TeamMember[]>(membersKey(userId), (old = []) => [...old, member]),
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteMember(id),
    onSuccess: (_void, id) => {
      qc.setQueryData<TeamMember[]>(membersKey(userId), (old = []) => old.filter((m) => m.id !== id))
      // The database unassigned them everywhere (on delete cascade); mirror that.
      qc.setQueryData<Task[]>(tasksKey(userId), (old = []) =>
        old.map((t) => (t.assignee_ids.includes(id) ? { ...t, assignee_ids: t.assignee_ids.filter((m) => m !== id) } : t)),
      )
    },
  })
  return { create, remove }
}

export function useComments(taskId: string) {
  return useQuery({ queryKey: commentsKey(taskId), queryFn: () => fetchComments(taskId), staleTime: 0 })
}

export function useCommentMutations(taskId: string) {
  const qc = useQueryClient()
  const key = commentsKey(taskId)
  const create = useMutation({
    mutationFn: (body: string) => createComment(taskId, body),
    onSuccess: (comment) => qc.setQueryData<TaskComment[]>(key, (old = []) => [...old, comment]),
  })
  const remove = useMutation({
    mutationFn: (id: string) => deleteComment(id),
    onSuccess: (_void, id) => qc.setQueryData<TaskComment[]>(key, (old = []) => old.filter((c) => c.id !== id)),
  })
  return { create, remove }
}
