import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PharmacyNetworkDashboard } from './pharmacy-network-dashboard';
import { PrivateWorkspaceStatus } from './private-workspace-status';

describe('canonical pharmacy owner dashboard', () => {
  it('exposes the existing private sections with matching in-page navigation', () => {
    const html = renderToStaticMarkup(<PharmacyNetworkDashboard />);
    for (const id of ['wpn-status','wpn-credentials','wpn-stock']) {
      expect(html).toContain('href="#'+id+'"');
      expect(html).toContain('id="'+id+'"');
    }
    expect(html).toContain('Connected workspace status');
    expect(html).toContain('Drug licence and pharmacist credentials');
    expect(html).toContain('Stock and disclosure drafts');
    expect(html).not.toContain('FICTIONAL DATA ONLY — NOT YOUR PHARMACY');
    expect(html).not.toContain('Save private draft');
  });
  it('shows an explicit unconfirmed state after the shared summary is invalidated', () => {
    const html = renderToStaticMarkup(<PrivateWorkspaceStatus invalidated />);
    expect(html).toContain('Previous summary cleared');
    expect(html).not.toContain('Last checked:');
    expect(html).not.toContain('Both private stores responded');
  });
});
