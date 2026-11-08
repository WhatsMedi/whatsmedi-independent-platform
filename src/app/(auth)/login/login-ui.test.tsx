import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {describe,expect,it,vi} from 'vitest'
import Login from './page'
vi.mock('next/navigation',()=>({useSearchParams:()=>new URLSearchParams()}))
vi.stubGlobal('React',React)
describe('passwordless-first sign-in layout',()=>{
  it('puts WhatsApp, Google and Facebook first and keeps the email form collapsed',()=>{
    const html=renderToStaticMarkup(<Login/>);
    const whatsapp=html.indexOf('Start on WhatsApp'),google=html.indexOf('Continue with Google'),facebook=html.indexOf('Continue with Facebook'),fallback=html.indexOf('<details')
    expect(whatsapp).toBeGreaterThan(0);expect(google).toBeGreaterThan(whatsapp);expect(facebook).toBeGreaterThan(google);expect(fallback).toBeGreaterThan(facebook)
    expect(html).toMatch(/<details class=/);expect(html).not.toMatch(/<details[^>]*\bopen/)
    expect(html).toContain('name only if it is missing');expect(html).toContain('https://wa.me/917060112112?text=Hi')
    expect(html).not.toMatch(/<button[^>]*>Start on WhatsApp/)
  })
})
