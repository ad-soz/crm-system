import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AppearanceSection } from './AppearanceSection';

let permissions: string[] = [];
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', permissions } }),
}));

const setPreview = vi.fn();
vi.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    org: null,
    mine: null,
    setPreview,
    saveMine: vi.fn(),
    clearMine: vi.fn(),
    saveOrg: vi.fn(),
    clearOrg: vi.fn(),
  }),
}));
vi.mock('@/context/ToastContext', () => ({ useToast: () => ({ toast: vi.fn() }) }));

describe('AppearanceSection (Settings card)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    permissions = [];
  });

  it('is a titled card with the theme options, including Glow', () => {
    render(<AppearanceSection />);
    expect(screen.getByText('Appearance')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Glow' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Corners' })).toBeInTheDocument();
    expect(screen.getByLabelText('Theme preview')).toBeInTheDocument();
  });

  it('gives everyone their own appearance, without the organisation tab', () => {
    render(<AppearanceSection />);
    expect(screen.getByText('My appearance')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Organisation default' })).not.toBeInTheDocument();
  });

  it('has no organisation default, even for people who can manage it: that is set under Settings > Organisation', () => {
    permissions = ['appearance.manage'];
    render(<AppearanceSection />);
    expect(screen.getByText('My appearance')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Organisation default' })).not.toBeInTheDocument();
    expect(screen.queryByText('Organisation default')).not.toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
  });

  it('always previews the person\'s own draft while the page is open', () => {
    render(<AppearanceSection />);
    expect(setPreview).toHaveBeenCalledWith(expect.objectContaining({ mode: expect.any(String) }));
  });
});
