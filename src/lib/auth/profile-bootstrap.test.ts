import { PGlite } from '@electric-sql/pglite'
import { readFile } from 'node:fs/promises'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
let db:PGlite
beforeAll(async()=>{
  db=new PGlite();await db.waitReady
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
  create table public.accounts(id uuid primary key default gen_random_uuid(),name text not null,owner_user_id uuid references auth.users(id));
  create table public.profiles(user_id uuid primary key references auth.users(id),full_name text not null,email text not null,account_id uuid references accounts(id),account_role text not null);`)
  await db.exec(await readFile('supabase/migrations/20261107181340_passwordless_profile_bootstrap.sql','utf8'))
  await db.exec('create trigger create_profile after insert on auth.users for each row execute function handle_new_user()')
})
afterAll(async()=>{if(db)await db.close()})
describe('passwordless-compatible account bootstrap',()=>{
  it('accepts a verified phone/social identity without requiring a fabricated email',async()=>{
    const id=randomUUID();await db.query('insert into auth.users values($1,null,$2)',[id,JSON.stringify({name:'Verified Person'})])
    const row=(await db.query<{full_name:string;email:string}>('select full_name,email from profiles where user_id=$1',[id])).rows[0]
    expect(row).toEqual({full_name:'Verified Person',email:''})
  })
  it('uses provider-supplied full_name and leaves a genuinely missing name empty',async()=>{
    const known=randomUUID(),unknown=randomUUID()
    await db.query('insert into auth.users values($1,$2,$3)',[known,'known@example.test',JSON.stringify({full_name:'Known Name'})])
    await db.query("insert into auth.users values($1,null,'{}')",[unknown])
    expect((await db.query<{full_name:string}>('select full_name from profiles where user_id=$1',[known])).rows[0].full_name).toBe('Known Name')
    expect((await db.query<{full_name:string}>('select full_name from profiles where user_id=$1',[unknown])).rows[0].full_name).toBe('')
  })
  it('ignores user-supplied organisation/clinical roles and creates only a separate personal account',async()=>{
    const id=randomUUID(),foreign=randomUUID()
    await db.query('insert into auth.users values($1,null,$2)',[id,JSON.stringify({name:'Name',account_id:foreign,account_role:'clinician',provider_verified:true})])
    const row=(await db.query<{account_id:string;account_role:string}>('select account_id,account_role from profiles where user_id=$1',[id])).rows[0]
    expect(row.account_id).not.toBe(foreign);expect(row.account_role).toBe('owner')
  })
})
