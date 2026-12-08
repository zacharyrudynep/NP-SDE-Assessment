// rls-test.mjs
// End-to-end RLS check against a real Supabase project, through the same
// public API and anon key the browser uses. Creates two separate anonymous
// guests and proves neither can read, update or delete the other's tasks.
//
// Run: npm run test:rls   (reads VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY from .env)
// Needs: the migration applied and anonymous sign-ins enabled.
// Leaves behind two anonymous users in Authentication > Users (their tasks are deleted).

import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Create .env from .env.example first.')
  process.exit(1)
}

const newClient = () =>
  createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

let failures = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? `  (${detail})` : ''}`)
  if (!ok) failures++
}

async function guest(label) {
  const client = newClient()
  const { data, error } = await client.auth.signInAnonymously()
  if (error) throw new Error(`${label}: anonymous sign-in failed: ${error.message}`)
  return { client, id: data.user.id }
}

const a = await guest('Guest A')
const b = await guest('Guest B')
check('Two distinct anonymous guests were created', a.id !== b.id)

// A creates a task. user_id is filled in by the database default.
const { data: aTask, error: insertErr } = await a.client
  .from('tasks')
  .insert({ title: 'A private task' })
  .select()
  .single()
check('A can create a task', !insertErr && aTask, insertErr?.message)
if (!aTask) process.exit(1)
check('Task user_id is set to A automatically', aTask.user_id === a.id)

const { data: bTask } = await b.client.from('tasks').insert({ title: 'B private task' }).select().single()
check('B can create a task', !!bTask)

// READ
const { data: bSees } = await b.client.from('tasks').select('id')
check('B lists only its own tasks', bSees?.length === 1 && bSees[0].id === bTask?.id, JSON.stringify(bSees))
const { data: bById } = await b.client.from('tasks').select('id').eq('id', aTask.id)
check("B cannot read A's task by id", bById?.length === 0)

// UPDATE
const { data: bUpdated } = await b.client
  .from('tasks')
  .update({ title: 'hacked by B', status: 'done' })
  .eq('id', aTask.id)
  .select()
check("B cannot update A's task", (bUpdated?.length ?? 0) === 0)
const { error: handOffErr } = await b.client.from('tasks').update({ user_id: a.id }).eq('id', bTask?.id)
check('B cannot reassign its own task to A', !!handOffErr)

// DELETE
const { data: bDeleted } = await b.client.from('tasks').delete().eq('id', aTask.id).select()
check("B cannot delete A's task", (bDeleted?.length ?? 0) === 0)

// INSERT spoofing
const { error: spoofErr } = await b.client.from('tasks').insert({ title: 'planted by B', user_id: a.id })
check('B cannot insert a task owned by A', !!spoofErr)

// A's task is untouched
const { data: aAfter } = await a.client.from('tasks').select('*').eq('id', aTask.id).single()
check("A's task still exists and is unchanged", aAfter?.title === 'A private task' && aAfter?.status === 'todo')
const { data: aSees } = await a.client.from('tasks').select('id')
check('A lists only its own tasks', aSees?.length === 1)

// Signed-out requests
const { data: anonRows, error: anonErr } = await newClient().from('tasks').select('id')
check('Signed-out requests cannot read tasks', !!anonErr || anonRows?.length === 0)

// Cleanup (each guest deletes its own task)
await a.client.from('tasks').delete().eq('id', aTask.id)
if (bTask) await b.client.from('tasks').delete().eq('id', bTask.id)

console.log(failures === 0 ? '\nALL RLS CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
