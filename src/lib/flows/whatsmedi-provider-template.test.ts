import { describe, expect, it } from 'vitest';
import { getFlowTemplate, listFlowTemplates } from './templates';
import { validateFlowForActivation } from './validate';
import { PROVIDER_TYPES, PROVIDER_TYPE_REGISTRY } from '../../whatsmedi/provider-experience/provider-type-registry';

const template = getFlowTemplate('whatsmedi_providerverse')!;
const byKey = new Map(template.nodes.map(n => [n.node_key, n]));
const config = (key: string) => byKey.get(key)!.config as Record<string, unknown>;
const next = (key: string) => config(key).next_node_key as string;
const choices = (key: string) => config(key).buttons as { reply_id: string; title: string; next_node_key: string }[];

describe('WhatsMedi provider WhatsApp conversation', () => {
  it('is exposed in the existing template registry with an isolated exact entry trigger', () => {
    expect(listFlowTemplates().some(t => t.slug === template.slug)).toBe(true);
    expect(template.trigger_config).toMatchObject({ match_type: 'exact' });
    expect(template.trigger_config.keywords).not.toContain('/provider');
    expect(template.trigger_config.keywords).not.toContain('hi');
  });
  it('passes existing activation validation including reachability and Meta limits', () => {
    expect(validateFlowForActivation({ ...template, trigger_config: { ...template.trigger_config } }, template.nodes as Parameters<typeof validateFlowForActivation>[1])).toEqual([]);
  });
  it('requires affirmative setup consent before collecting business details', () => {
    expect(next('start')).toBe('purpose');
    expect(choices('consent').find(b => b.reply_id === 'wm_consent_yes')?.next_node_key).toBe('category_one');
    expect(choices('consent').find(b => b.reply_id === 'wm_consent_no')?.next_node_key).toBe('declined');
    expect(next('declined')).toBe('end');
    expect(byKey.get('end')?.node_type).toBe('end');
  });
  it('makes every category reachable in two bounded menus', () => {
    const rows = ['category_one', 'category_two'].flatMap(k => (config(k).sections as { rows: { next_node_key: string }[] }[]).flatMap(s => s.rows));
    for (const type of PROVIDER_TYPES) expect(rows.some(r => r.next_node_key === `${type}_name`)).toBe(true);
    expect(rows.filter(r => r.next_node_key.endsWith('_name'))).toHaveLength(PROVIDER_TYPES.length);
  });
  for (const type of PROVIDER_TYPES) {
    it(`${type}: completes tailored intake, edit/cancel and independent-review handoff`, () => {
      let key = `${type}_name`;
      const captured: string[] = [];
      while (byKey.get(key)?.node_type === 'collect_input') {
        captured.push(config(key).var_key as string);
        key = next(key);
      }
      expect(captured).toEqual(['provider_name', 'provider_contact', 'provider_location', 'provider_service', 'provider_availability']);
      expect(key).toBe(`${type}_review`);
      const review = choices(key);
      expect(review.find(b => b.reply_id === `wm_edit_${type}`)?.next_node_key).toBe(`${type}_name`);
      expect(review.find(b => b.reply_id === `wm_cancel_${type}`)?.next_node_key).toBe('end');
      expect(review.find(b => b.reply_id === `wm_confirm_${type}`)?.next_node_key).toBe(`${type}_next`);
      expect(next(`${type}_next`)).toBe(`${type}_handoff`);
      expect(byKey.get(`${type}_handoff`)?.node_type).toBe('handoff');
      const note = config(`${type}_handoff`).note as string;
      expect(note).toContain(`providerType=${type}`);
      expect(note).toContain('independent credential review');
      for (const credential of PROVIDER_TYPE_REGISTRY[type].credentials) {
        expect(config(`${type}_next`).text).toContain(credential.replaceAll('_', ' '));
      }
      expect(config(`${type}_next`).text).toContain('not active yet');
    });
  }
  it('routes daily actions to accountable support without granting approval or changing records', () => {
    const rows = (config('desk').sections as { rows: { next_node_key: string }[] }[]).flatMap(s => s.rows);
    expect(rows).toHaveLength(7);
    for (const row of rows) {
      expect(byKey.get(row.next_node_key)?.node_type).toBe('handoff');
      expect(config(row.next_node_key).note).toContain('Verify sender-to-provider membership');
    }
    expect(template.nodes.some(n => ['http_fetch', 'set_tag'].includes(n.node_type))).toBe(false);
  });
});
