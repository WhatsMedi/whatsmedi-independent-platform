import {describe,expect,it} from 'vitest'
import {displayName,socialCallbackUrl} from './social'
describe('social login intent and name completion',()=>{
  it('preserves a safe product destination and invitation without external redirects',()=>{
    const url=new URL(socialCallbackUrl('https://site.example','/provider',null));expect(url.pathname).toBe('/auth/social');expect(url.searchParams.get('next')).toBe('/provider')
    expect(new URL(socialCallbackUrl('https://site.example','https://evil.example',null)).searchParams.get('next')).toBe('/whatsmedi-ai?view=Today')
    expect(new URL(socialCallbackUrl('https://site.example',null,'a/b')).searchParams.get('invite')).toBe('a/b')
  })
  it('accepts a bounded non-empty name only',()=>{expect(displayName(' Name ')).toBe('Name');expect(displayName('')).toBeNull();expect(displayName({name:'x'})).toBeNull();expect(displayName('x'.repeat(121))).toBeNull()})
})
