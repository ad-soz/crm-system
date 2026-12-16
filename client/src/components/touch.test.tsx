import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { queryClient } from '@/lib/queryClient';
import { allCompaniesQuery, allPeopleQuery } from '@/hooks/queries';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

describe('touch screens', () => {
  it('give every button a target at least 40 px square, without changing it for a mouse', () => {
    render(
      <>
        <Button>Save</Button>
        <Button size="icon" className="h-6 w-6" aria-label="Small icon" />
      </>,
    );
    for (const b of [screen.getByRole('button', { name: 'Save' }), screen.getByRole('button', { name: 'Small icon' })]) {
      expect(b).toHaveClass('touch:min-h-10', 'touch:min-w-10');
    }
    // The mouse size is untouched: a small icon button keeps its own size.
    expect(screen.getByRole('button', { name: 'Small icon' })).toHaveClass('h-6', 'w-6');
  });

  it('use 16 px text in fields, so iPhones do not zoom the page when one is tapped', () => {
    render(
      <>
        <Input aria-label="Name" />
        <Select aria-label="Stage" options={[]} />
        <Textarea aria-label="Note" />
      </>,
    );
    for (const name of ['Name', 'Stage', 'Note']) expect(screen.getByLabelText(name)).toHaveClass('touch:text-base');
    expect(screen.getByLabelText('Name')).toHaveClass('touch:min-h-10', 'text-sm');
  });

  it('are what the touch: styles are for (a finger as the main pointer)', () => {
    const config = readFileSync(join(__dirname, '..', '..', 'tailwind.config.js'), 'utf8');
    expect(config).toMatch(/addVariant\('touch', '@media \(pointer: coarse\)'\)/);
  });
});

describe('the dropdowns in the forms', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    queryClient.clear();
    (api.get as unknown as Mock).mockResolvedValue({ data: { data: [{ id: 'x', name: 'X' }] } });
  });

  it('ask for company names only', async () => {
    await queryClient.fetchQuery(allCompaniesQuery());
    expect(api.get).toHaveBeenCalledWith('/companies', { params: { limit: 500, fields: 'options' } });
  });

  it('ask for people names only', async () => {
    await queryClient.fetchQuery(allPeopleQuery());
    expect(api.get).toHaveBeenCalledWith('/people', { params: { limit: 500, fields: 'options' } });
  });

  it('keep the same cache entries, so saving a company or person still refreshes them', async () => {
    expect(allCompaniesQuery().queryKey).toEqual(['companies-all']);
    expect(allPeopleQuery().queryKey).toEqual(['people-all']);
    await waitFor(() => expect(true).toBe(true));
  });
});
